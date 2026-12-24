import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BiomeId, TrafficDir, WeatherId } from '../core/types';
import { BIOME_VISUALS } from './palette';
import { LANE_WIDTH, ROAD_HALF_WIDTH, sampleRelativeRoadOffset, type RoadSample } from './road-math';
import { createAsphaltBumpTexture, createAsphaltTexture, createGroundTexture } from './visuals';

const SEGMENTS = 56;
const SEG_LEN = 5.5; // 308 m continuous highway ribbon
const START_OFFSET = -18;
const ROAD_TEX_M = 24; // one 512px tile spans 24 m -> realistic 3m dashes
const GANTRY_SPACING = 110;
const MAX_GANTRIES = 4;

function trs(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)
  );
}

function coloredGeo(geo: THREE.BufferGeometry, colorHex: string, matrix: THREE.Matrix4): THREE.BufferGeometry {
  let g = geo.clone();
  if (g.index) g = g.toNonIndexed();
  g.applyMatrix4(matrix);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(colorHex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function mergeColored(parts: Array<{ geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }>): THREE.BufferGeometry {
  const geos = parts.map(p => coloredGeo(p.geo, p.color, p.matrix));
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

/** Jersey-barrier concrete pattern with expansion seams and amber reflectors. */
function createBarrierTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#d7dde4');
  grad.addColorStop(0.45, '#b6bec8');
  grad.addColorStop(1, '#828b97');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);
  // Aggregate speckle
  for (let i = 0; i < 380; i++) {
    const x = (i * 53) % 128;
    const y = (i * 29) % 64;
    const v = 130 + ((i * 37) % 70);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 8},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Expansion seams
  ctx.fillStyle = 'rgba(30,38,48,0.5)';
  ctx.fillRect(0, 0, 3, 64);
  ctx.fillRect(126, 0, 2, 64);
  // Dark base grime
  const base = ctx.createLinearGradient(0, 46, 0, 64);
  base.addColorStop(0, 'rgba(30,36,44,0)');
  base.addColorStop(1, 'rgba(24,30,38,0.55)');
  ctx.fillStyle = base;
  ctx.fillRect(0, 46, 128, 18);
  // Reflectors
  for (const rx of [22, 80]) {
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(rx - 2, 14, 20, 12);
    ctx.fillStyle = '#ff9d2e';
    ctx.fillRect(rx + 1, 17, 14, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Overhead highway guide sign with clean-room route text and lane arrows. */
function createSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#0e7a44');
  g.addColorStop(1, '#07572f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 56px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('VELO RTE 3', 34, 58);
  ctx.font = 'bold 32px sans-serif';
  ctx.fillStyle = '#d9fbe8';
  ctx.fillText('NEXT EXIT 4 km', 34, 114);
  // Up-right arrow
  ctx.save();
  ctx.translate(438, 80);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, 44);
  ctx.lineTo(14, -12);
  ctx.lineTo(14, 18);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(34, -34);
  ctx.lineTo(14, -10);
  ctx.lineTo(34, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class RoadRenderer {
  public readonly group = new THREE.Group();
  private roadMesh: THREE.Mesh;
  private roadGeom: THREE.BufferGeometry;
  private roadMat: THREE.MeshStandardMaterial;
  private groundMesh: THREE.Mesh;
  private groundMat: THREE.MeshStandardMaterial;
  private groundTexCache = new Map<BiomeId, THREE.CanvasTexture>();
  private barriers: THREE.InstancedMesh;
  private gantries: THREE.InstancedMesh;
  private signBoards: THREE.InstancedMesh;
  private roadTexOne: THREE.CanvasTexture;
  private roadTexTwo: THREE.CanvasTexture;
  private bumpTex: THREE.Texture;
  private readonly tmp: RoadSample = { x: 0, y: 0, dx: 0, dy: 0 };
  private readonly dummy = new THREE.Object3D();
  private biome: BiomeId = 'highway';

  constructor() {
    this.roadTexOne = createAsphaltTexture(false);
    this.roadTexTwo = createAsphaltTexture(true);
    this.bumpTex = createAsphaltBumpTexture();
    this.bumpTex.repeat.set(5, 10);

    // Pre-allocate dynamic curved highway strip (SEGMENTS+1 rows × 2 verts)
    const vertCount = (SEGMENTS + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= SEGMENTS; i++) {
      const v = i / SEGMENTS;
      uvs[i * 4] = 0;
      uvs[i * 4 + 1] = (START_OFFSET + v * SEGMENTS * SEG_LEN) / ROAD_TEX_M;
      uvs[i * 4 + 2] = 1;
      uvs[i * 4 + 3] = uvs[i * 4 + 1];
      if (i < SEGMENTS) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    this.roadGeom = new THREE.BufferGeometry();
    this.roadGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.roadGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.roadGeom.setIndex(indices);

    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTexTwo,
      bumpMap: this.bumpTex,
      bumpScale: 0.02,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 1.0
    });

    this.roadMesh = new THREE.Mesh(this.roadGeom, this.roadMat);
    this.roadMesh.frustumCulled = false;
    this.group.add(this.roadMesh);

    // Vast textured surrounding ground plane below road elevation
    this.groundMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96, metalness: 0 });
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), this.groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.set(0, -0.45, -180);
    this.group.add(this.groundMesh);

    // Pooled concrete Jersey barrier guardrails along both shoulders
    const barrierTex = createBarrierTexture();
    this.barriers = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.46, 0.92, SEG_LEN * 0.995),
      new THREE.MeshStandardMaterial({ color: '#ffffff', map: barrierTex, roughness: 0.72, metalness: 0.08 }),
      SEGMENTS * 2
    );
    this.barriers.frustumCulled = false;
    this.group.add(this.barriers);

    // Overhead sign gantries (steel frame + textured guide sign)
    const halfSpan = ROAD_HALF_WIDTH + 1.25;
    const steel = '#5d6878';
    const gantryGeo = mergeColored([
      { geo: new THREE.BoxGeometry(0.26, 6.7, 0.26), color: steel, matrix: trs(-halfSpan, 3.35, 0) },
      { geo: new THREE.BoxGeometry(0.26, 6.7, 0.26), color: steel, matrix: trs(halfSpan, 3.35, 0) },
      { geo: new RoundedBoxGeometry(halfSpan * 2 + 0.5, 0.34, 0.34, 2, 0.05), color: steel, matrix: trs(0, 6.35, 0) },
      { geo: new RoundedBoxGeometry(6.9, 2.2, 0.14, 2, 0.05), color: '#334155', matrix: trs(0, 5.42, -0.06) },
      { geo: new THREE.BoxGeometry(0.14, 1.2, 0.14), color: steel, matrix: trs(-2.2, 6.0, 0, 0, 0, 0.55) },
      { geo: new THREE.BoxGeometry(0.14, 1.2, 0.14), color: steel, matrix: trs(2.2, 6.0, 0, 0, 0, -0.55) }
    ]);
    this.gantries = new THREE.InstancedMesh(
      gantryGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55 }),
      MAX_GANTRIES
    );
    this.gantries.frustumCulled = false;
    this.signBoards = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(6.5, 1.95),
      new THREE.MeshStandardMaterial({
        map: createSignTexture(),
        roughness: 0.55,
        metalness: 0.05,
        emissive: '#ffffff',
        emissiveMap: null,
        emissiveIntensity: 0
      }),
      MAX_GANTRIES
    );
    this.signBoards.frustumCulled = false;
    this.group.add(this.gantries, this.signBoards);
  }

  public applyTheme(biome: BiomeId, weather: WeatherId, trafficDir: TrafficDir): void {
    this.biome = biome;
    const bv = BIOME_VISUALS[biome];
    this.roadMat.map = trafficDir === 'twoway' ? this.roadTexTwo : this.roadTexOne;
    const wet = weather === 'rain';
    this.roadMat.roughness = wet ? 0.26 : weather === 'snow' ? 0.52 : 0.8;
    this.roadMat.metalness = wet ? 0.32 : weather === 'snow' ? 0.12 : 0.06;
    this.roadMat.bumpScale = wet ? 0.007 : 0.02;
    this.roadMat.envMapIntensity = wet ? 1.65 : 1.0;
    this.roadMat.needsUpdate = true;

    let gtex = this.groundTexCache.get(biome);
    if (!gtex) {
      gtex = createGroundTexture(biome);
      this.groundTexCache.set(biome, gtex);
    }
    this.groundMat.map = gtex;
    this.groundMat.color.set('#ffffff');
    this.groundMat.needsUpdate = true;

    (this.barriers.material as THREE.MeshStandardMaterial).color.set(bv.barrierColor);
    // Slight wet darkening on concrete barriers
    (this.barriers.material as THREE.MeshStandardMaterial).roughness = wet ? 0.42 : 0.72;
    const signMat = this.signBoards.material as THREE.MeshStandardMaterial;
    signMat.emissiveMap = signMat.map;
    signMat.emissiveIntensity = 0.18;
    signMat.needsUpdate = true;
  }

  public update(playerS: number, playerX: number): void {
    const posAttr = this.roadGeom.getAttribute('position') as THREE.BufferAttribute;
    const uvAttr = this.roadGeom.getAttribute('uv') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const uv = uvAttr.array as Float32Array;

    const d = this.dummy;
    const startOffset = START_OFFSET;

    for (let i = 0; i <= SEGMENTS; i++) {
      const ds = startOffset + i * SEG_LEN;
      const sWorld = playerS + ds;
      sampleRelativeRoadOffset(sWorld, playerS, this.biome, this.tmp);
      const cx = this.tmp.x - playerX;
      const cy = this.tmp.y;
      const z = -ds;
      const hw = ROAD_HALF_WIDTH + 0.85;

      arr[i * 6] = cx - hw;
      arr[i * 6 + 1] = cy;
      arr[i * 6 + 2] = z;

      arr[i * 6 + 3] = cx + hw;
      arr[i * 6 + 4] = cy;
      arr[i * 6 + 5] = z;

      const vScroll = sWorld / ROAD_TEX_M;
      uv[i * 4 + 1] = vScroll;
      uv[i * 4 + 3] = vScroll;

      if (i < SEGMENTS) {
        const yaw = Math.atan2(this.tmp.dx, 1);
        const pitch = -Math.atan2(this.tmp.dy, 1);
        // Left & right guardrails
        d.position.set(cx - hw - 0.15, cy + 0.42, z - SEG_LEN * 0.5);
        d.rotation.set(pitch, yaw, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.barriers.setMatrixAt(i * 2, d.matrix);

        d.position.set(cx + hw + 0.15, cy + 0.42, z - SEG_LEN * 0.5);
        d.updateMatrix();
        this.barriers.setMatrixAt(i * 2 + 1, d.matrix);
      }
    }

    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    this.roadGeom.computeVertexNormals();
    this.barriers.instanceMatrix.needsUpdate = true;

    // Overhead guide signs spaced along the highway
    const base = Math.floor(playerS / GANTRY_SPACING);
    let gCount = 0;
    for (let k = 0; k < MAX_GANTRIES; k++) {
      const sWorld = (base + k) * GANTRY_SPACING + 46;
      const ds = sWorld - playerS;
      if (ds < 18 || ds > 350) continue;
      sampleRelativeRoadOffset(sWorld, playerS, this.biome, this.tmp);
      const gx = this.tmp.x - playerX;
      const gy = this.tmp.y;
      const yaw = Math.atan2(this.tmp.dx, 1);
      const pitch = -Math.atan2(this.tmp.dy, 1);

      d.position.set(gx, gy, -ds);
      d.rotation.set(0, yaw, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.gantries.setMatrixAt(gCount, d.matrix);

      d.position.set(gx + Math.sin(yaw) * 0.12, gy + 5.42, -ds + Math.cos(yaw) * 0.12);
      d.rotation.set(pitch, yaw, 0);
      d.updateMatrix();
      this.signBoards.setMatrixAt(gCount, d.matrix);
      gCount++;
    }
    this.gantries.count = gCount;
    this.signBoards.count = gCount;
    this.gantries.instanceMatrix.needsUpdate = true;
    this.signBoards.instanceMatrix.needsUpdate = true;
    void LANE_WIDTH;
  }
}
