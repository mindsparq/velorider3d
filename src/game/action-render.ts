import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BiomeId } from '../core/types';
import type { ActionEntity, ActionState, DroneVariant } from './action-sim';
import { LANE_CENTERS, ROAD_HALF_WIDTH, sampleRelativeRoadOffset, type RoadSample } from './road-math';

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

/** Zebra crossing decal with worn paint + amber warning border. */
function createCrosswalkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 160);
  // Amber warning bands top/bottom
  ctx.fillStyle = 'rgba(245,158,11,0.85)';
  ctx.fillRect(0, 4, 512, 12);
  ctx.fillRect(0, 144, 512, 12);
  // Zebra bars across the road width (bars run along road direction)
  const bars = 15;
  const pitch = 512 / bars;
  for (let i = 0; i < bars; i++) {
    const x = i * pitch + pitch * 0.22;
    const w = pitch * 0.56;
    ctx.fillStyle = 'rgba(232,238,246,0.9)';
    ctx.fillRect(x, 22, w, 116);
    // Wear speckle
    ctx.fillStyle = 'rgba(40,44,52,0.28)';
    for (let k = 0; k < 14; k++) {
      const px = x + ((i * 37 + k * 53) % Math.max(1, Math.floor(w)));
      const py = 24 + ((i * 19 + k * 41) % 110);
      ctx.fillRect(px, py, 2, 2 + (k % 3));
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Wedge jump ramp: alternating steel/amber deck, dark side walls, rising along -Z. */
function buildRampGeometry(): THREE.BufferGeometry {
  const W = 1.42;
  const H = 0.88;
  const L = 2.15;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const tri = (a: number[], b: number[], d: number[], hex: string) => {
    c.set(hex);
    for (const p of [a, b, d]) {
      pos.push(p[0], p[1], p[2]);
      col.push(c.r, c.g, c.b);
    }
  };
  const quad = (a: number[], b: number[], d: number[], e: number[], hex: string) => {
    tri(a, b, d, hex);
    tri(a, d, e, hex);
  };
  const yAt = (z: number) => ((L - z) / (2 * L)) * H;
  // Deck: 7 alternating chevron bands
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const z0 = L - (i / bands) * 2 * L;
    const z1 = L - ((i + 1) / bands) * 2 * L;
    const y0 = yAt(z0);
    const y1 = yAt(z1);
    quad([-W, y0, z0], [W, y0, z0], [W, y1, z1], [-W, y1, z1], i % 2 === 0 ? '#475569' : '#f59e0b');
  }
  // Side walls
  for (const sx of [-W, W]) {
    tri([sx, 0, L], [sx, 0, -L], [sx, H, -L], '#1e293b');
  }
  // Back face
  quad([-W, 0, -L], [W, 0, -L], [W, H, -L], [-W, H, -L], '#0f172a');
  // Front lip
  quad([-W, 0, L], [W, 0, L], [W, 0.02, L], [-W, 0.02, L], '#fbbf24');

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function buildBarricadeGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }> = [
    { geo: new THREE.BoxGeometry(2.3, 0.5, 0.12), color: '#f1f5f9', matrix: trs(0, 0.82, 0) },
    { geo: new THREE.BoxGeometry(0.2, 0.76, 0.16), color: '#1f2937', matrix: trs(-0.86, 0.38, 0) },
    { geo: new THREE.BoxGeometry(0.2, 0.76, 0.16), color: '#1f2937', matrix: trs(0.86, 0.38, 0) },
    { geo: new THREE.BoxGeometry(0.56, 0.07, 0.62), color: '#111827', matrix: trs(-0.86, 0.035, 0) },
    { geo: new THREE.BoxGeometry(0.56, 0.07, 0.62), color: '#111827', matrix: trs(0.86, 0.035, 0) },
    { geo: new THREE.BoxGeometry(0.3, 0.1, 0.2), color: '#fbbf24', matrix: trs(0, 1.12, 0) }
  ];
  // Diagonal amber hazard stripes on both faces
  for (const sz of [-0.075, 0.075]) {
    for (let i = -2; i <= 2; i++) {
      parts.push({
        geo: new THREE.BoxGeometry(0.18, 0.5, 0.02),
        color: '#f97316',
        matrix: trs(i * 0.44, 0.82, sz, 0, 0, 0.5)
      });
    }
  }
  return mergeColored(parts);
}

function buildConeGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }> = [
    { geo: new THREE.BoxGeometry(0.64, 0.07, 0.64), color: '#1f2937', matrix: trs(0, 0.035, 0) },
    { geo: new THREE.ConeGeometry(0.3, 0.72, 8), color: '#f97316', matrix: trs(0, 0.43, 0) },
    { geo: new THREE.CylinderGeometry(0.17, 0.22, 0.1, 8), color: '#f8fafc', matrix: trs(0, 0.46, 0) }
  ];
  return mergeColored(parts);
}

function buildPedestrianGeometry(): THREE.BufferGeometry {
  const jacket = '#0ea5e9';
  const parts: Array<{ geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }> = [
    // Legs
    { geo: new THREE.BoxGeometry(0.15, 0.62, 0.17), color: '#1f2937', matrix: trs(-0.11, 0.31, 0) },
    { geo: new THREE.BoxGeometry(0.15, 0.62, 0.17), color: '#1f2937', matrix: trs(0.11, 0.31, 0) },
    // Torso
    { geo: new THREE.BoxGeometry(0.42, 0.58, 0.24), color: jacket, matrix: trs(0, 0.92, 0) },
    // Arms
    { geo: new THREE.BoxGeometry(0.12, 0.5, 0.14), color: '#0284c7', matrix: trs(-0.28, 0.9, 0, 0, 0, 0.08) },
    { geo: new THREE.BoxGeometry(0.12, 0.5, 0.14), color: '#0284c7', matrix: trs(0.28, 0.9, 0, 0, 0, -0.08) },
    // Backpack (orange accents aid visibility in night/rain)
    { geo: new THREE.BoxGeometry(0.3, 0.36, 0.14), color: '#f97316', matrix: trs(0, 0.96, 0.19) },
    // Head + hair
    { geo: new THREE.SphereGeometry(0.145, 8, 6), color: '#f1c27d', matrix: trs(0, 1.36, 0) },
    { geo: new THREE.BoxGeometry(0.27, 0.09, 0.26), color: '#3b2417', matrix: trs(0, 1.47, 0) }
  ];
  return mergeColored(parts);
}

function buildDroneBodyGeometry(variant: DroneVariant = 'scout'): THREE.BufferGeometry {
  const s = variant === 'gunship' ? 1.25 : variant === 'mortar' ? 1.15 : 1;
  const parts: Array<{ geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }> = [
    // Armoured hull (fictional hovering riot drone — clearly not any real vehicle)
    { geo: new THREE.OctahedronGeometry(0.42 * s, 0), color: variant === 'mortar' ? '#57535e' : '#334155', matrix: trs(0, 0, 0, 0, 0, 0) },
    { geo: new THREE.BoxGeometry(0.5 * s, 0.14 * s, 0.62 * s), color: '#0f172a', matrix: trs(0, 0.08 * s, 0) },
    { geo: new THREE.BoxGeometry(0.62 * s, 0.06 * s, 0.1 * s), color: '#475569', matrix: trs(-0.46 * s, 0.16 * s, 0, 0, Math.PI / 4, 0) },
    { geo: new THREE.BoxGeometry(0.62 * s, 0.06 * s, 0.1 * s), color: '#475569', matrix: trs(0.46 * s, 0.16 * s, 0, 0, -Math.PI / 4, 0) },
    // Rotor pods at the four corners (scout) / engine nacelles (gunship) / mortar fins (mortar)
    { geo: new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.05 * s, 8), color: '#94a3b8', matrix: trs(-0.5 * s, 0.2 * s, 0.5 * s) },
    { geo: new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.05 * s, 8), color: '#94a3b8', matrix: trs(0.5 * s, 0.2 * s, 0.5 * s) },
    { geo: new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.05 * s, 8), color: '#94a3b8', matrix: trs(-0.5 * s, 0.2 * s, -0.5 * s) },
    { geo: new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.05 * s, 8), color: '#94a3b8', matrix: trs(0.5 * s, 0.2 * s, -0.5 * s) },
    // Underside cannon pod + stabiliser fins
    { geo: new THREE.ConeGeometry(0.16 * s, 0.34 * s, 6), color: '#1e293b', matrix: trs(0, -0.34 * s, 0, Math.PI, 0, 0) },
    { geo: new THREE.BoxGeometry(0.08 * s, 0.3 * s, 0.36 * s), color: variant === 'gunship' ? '#b91c1c' : variant === 'mortar' ? '#7c2d12' : '#7c2d12', matrix: trs(0, 0.36 * s, -0.1 * s) }
  ];
  return mergeColored(parts);
}

/**
 * Power-up pickups use distinct icon silhouettes (not a generic octahedron /
 * "container") plus a bright halo ring so they can never be mistaken for coins
 * or road obstacles:
 *  - nitro: upright N2O canister with white cap + yellow halo
 *  - shield: blue hexagonal badge with a white shield emblem + gold halo
 *  - repair: green medical cross in a dark disc + pale green halo
 */
function buildNitroIconGeometry(): THREE.BufferGeometry {
  return mergeColored([
    { geo: new THREE.TorusGeometry(0.42, 0.045, 8, 20), color: '#fde68a', matrix: trs(0, 0, 0) },
    { geo: new THREE.CylinderGeometry(0.15, 0.15, 0.44, 12), color: '#06b6d4', matrix: trs(0, -0.04, 0) },
    { geo: new THREE.CylinderGeometry(0.158, 0.158, 0.1, 12), color: '#ecfeff', matrix: trs(0, 0.06, 0) },
    { geo: new THREE.CylinderGeometry(0.065, 0.095, 0.13, 8), color: '#f8fafc', matrix: trs(0, 0.27, 0) },
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8), color: '#f59e0b', matrix: trs(0, 0.35, 0) }
  ]);
}

function buildShieldIconGeometry(): THREE.BufferGeometry {
  const hex = new THREE.CylinderGeometry(0.38, 0.38, 0.1, 6).rotateX(Math.PI / 2);
  return mergeColored([
    { geo: new THREE.TorusGeometry(0.44, 0.045, 8, 20), color: '#fde68a', matrix: trs(0, 0, 0) },
    { geo: hex, color: '#2563eb', matrix: trs(0, 0, 0) },
    { geo: new THREE.BoxGeometry(0.34, 0.1, 0.07), color: '#f8fafc', matrix: trs(0, 0.08, 0.08) },
    { geo: new THREE.BoxGeometry(0.34, 0.1, 0.07), color: '#f8fafc', matrix: trs(0, -0.1, 0.08) },
    { geo: new THREE.BoxGeometry(0.1, 0.3, 0.07), color: '#f8fafc', matrix: trs(0, -0.01, 0.08) }
  ]);
}

function buildRepairIconGeometry(): THREE.BufferGeometry {
  const disc = new THREE.CylinderGeometry(0.33, 0.33, 0.08, 16).rotateX(Math.PI / 2);
  return mergeColored([
    { geo: new THREE.TorusGeometry(0.42, 0.05, 8, 20), color: '#bbf7d0', matrix: trs(0, 0, 0) },
    { geo: disc, color: '#14532d', matrix: trs(0, 0, 0) },
    { geo: new THREE.BoxGeometry(0.46, 0.16, 0.1), color: '#22c55e', matrix: trs(0, 0, 0.07) },
    { geo: new THREE.BoxGeometry(0.16, 0.46, 0.1), color: '#22c55e', matrix: trs(0, 0, 0.07) }
  ]);
}

interface BoltFx {
  life: number;
  maxLife: number;
  s0: number; x0: number; y0: number;
  s1: number; x1: number; y1: number;
  color: THREE.Color;
  thick: number;
}

interface PopFx {
  life: number;
  maxLife: number;
  s: number; x: number; y: number;
  vs: number; vx: number; vy: number;
  size: number;
  color: THREE.Color;
}

/**
 * Instanced renderer for the Road Riot action layer.
 * 13 draw calls total regardless of how many coins, hazards, pedestrians,
 * drones or shot tracers are on screen.
 */
export class ActionRenderer {
  public readonly group = new THREE.Group();

  private coins: THREE.InstancedMesh;
  private pickNitro: THREE.InstancedMesh;
  private pickShield: THREE.InstancedMesh;
  private pickRepair: THREE.InstancedMesh;
  private cones: THREE.InstancedMesh;
  private barricades: THREE.InstancedMesh;
  private debris: THREE.InstancedMesh;
  private ramps: THREE.InstancedMesh;
  private crosswalks: THREE.InstancedMesh;
  private beacons: THREE.InstancedMesh;
  private peds: THREE.InstancedMesh;
  private droneBodies: THREE.InstancedMesh;
  private droneEyes: THREE.InstancedMesh;
  private fxMesh: THREE.InstancedMesh;

  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();
  private readonly tmpRoad: RoadSample = { x: 0, y: 0, dx: 0, dy: 0 };
  private readonly bolts: BoltFx[] = [];
  private readonly pops: PopFx[] = [];

  constructor() {
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24', metalness: 0.85, roughness: 0.24, emissive: '#b45309', emissiveIntensity: 0.6, envMapIntensity: 1.5
    });
    const pickMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const vertexStd = (rough: number, metal: number, env = 0.9) =>
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, envMapIntensity: env });
    const basicVertex = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

    const coinGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.06, 10).rotateX(Math.PI / 2);
    this.coins = new THREE.InstancedMesh(coinGeo, coinMat, 96);
    this.pickNitro = new THREE.InstancedMesh(buildNitroIconGeometry(), pickMat, 16);
    this.pickShield = new THREE.InstancedMesh(buildShieldIconGeometry(), pickMat, 16);
    this.pickRepair = new THREE.InstancedMesh(buildRepairIconGeometry(), pickMat, 16);
    this.cones = new THREE.InstancedMesh(buildConeGeometry(), vertexStd(0.55, 0.08), 48);
    this.barricades = new THREE.InstancedMesh(buildBarricadeGeometry(), vertexStd(0.5, 0.25), 24);
    this.debris = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.92, metalness: 0.05 }),
      32
    );
    this.ramps = new THREE.InstancedMesh(buildRampGeometry(), new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.5, metalness: 0.38, envMapIntensity: 1.1, side: THREE.DoubleSide
    }), 6);
    this.crosswalks = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2 + 2.4, 4.6),
      new THREE.MeshBasicMaterial({ map: createCrosswalkTexture(), transparent: true, depthWrite: false, toneMapped: false }),
      2
    );
    this.beacons = new THREE.InstancedMesh(
      mergeColored([
        { geo: new THREE.BoxGeometry(0.09, 1.32, 0.09), color: '#334155', matrix: trs(0, 0.66, 0) },
        { geo: new THREE.BoxGeometry(0.24, 0.32, 0.18), color: '#ffffff', matrix: trs(0, 1.46, 0) }
      ]),
      basicVertex,
      6
    );
    this.peds = new THREE.InstancedMesh(buildPedestrianGeometry(), vertexStd(0.78, 0.04, 0.6), 16);
    this.droneBodies = new THREE.InstancedMesh(buildDroneBodyGeometry(), vertexStd(0.4, 0.62, 1.2), 24);
    this.droneEyes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.15, 0.12), new THREE.MeshBasicMaterial({ toneMapped: false }), 24);
    this.fxMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({
        toneMapped: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
      }),
      160
    );

    const all = [
      this.coins, this.pickNitro, this.pickShield, this.pickRepair, this.cones, this.barricades, this.debris, this.ramps,
      this.crosswalks, this.beacons, this.peds, this.droneBodies, this.droneEyes, this.fxMesh
    ];
    for (const m of all) {
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    }
    // Ensure instanceColor buffers exist for the meshes that use per-instance tinting
    for (const m of [this.beacons, this.droneEyes, this.fxMesh]) {
      this.colorTmp.set('#ffffff');
      m.setColorAt(0, this.colorTmp);
    }
  }

  /**
   * Spawn an energy tracer between two world-space points (s along road, lane x,
   * height y). Each bolt is drawn as a thick coloured outer glow plus a thin
   * hot core so rider fire (cyan/white) and enemy fire (red/orange-yellow)
   * read clearly against any biome lighting.
   */
  public spawnBolt(
    s0: number, x0: number, y0: number,
    s1: number, x1: number, y1: number,
    kind: 'rider' | 'enemy' = 'rider'
  ): void {
    const isEnemy = kind === 'enemy';
    const outer = isEnemy ? '#ff2d1a' : '#12e4ff';
    const core = isEnemy ? '#ffe066' : '#ffffff';
    const life = isEnemy ? 0.21 : 0.12;
    const thick = isEnemy ? 0.19 : 0.15;
    if (this.bolts.length >= 36) this.bolts.splice(0, 2);
    this.bolts.push({
      life, maxLife: life, s0, x0, y0, s1, x1, y1,
      color: new THREE.Color(outer), thick
    });
    this.bolts.push({
      life, maxLife: life, s0, x0, y0, s1, x1, y1,
      color: new THREE.Color(core), thick: thick * 0.4
    });
  }

  /** Spawn a small burst of glowing particles. */
  public spawnPop(ws: number, wx: number, wy: number, colorHex: string, count = 6, speed = 4.2): void {
    for (let i = 0; i < count; i++) {
      if (this.pops.length >= 56) this.pops.shift();
      const a = (i / count) * Math.PI * 2 + Math.random() * 1.2;
      const up = 1.4 + Math.random() * 2.6;
      this.pops.push({
        life: 0.36 + Math.random() * 0.16,
        maxLife: 0.5,
        s: ws, x: wx, y: wy,
        vs: (Math.random() - 0.5) * speed,
        vx: Math.cos(a) * speed,
        vy: up,
        size: 0.1 + Math.random() * 0.08,
        color: new THREE.Color(colorHex)
      });
    }
  }

  public update(
    entities: readonly ActionEntity[],
    playerS: number,
    playerX: number,
    biome: BiomeId,
    timeSec: number,
    dt: number,
    state: ActionState
  ): void {
    const d = this.dummy;
    const road = this.tmpRoad;
    let coinN = 0, nitroN = 0, shieldN = 0, repairN = 0, coneN = 0, barN = 0, debrisN = 0, rampN = 0;
    let crossN = 0, beaconN = 0, pedN = 0, droneN = 0, eyeN = 0;

    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e.active || e.done) continue;
      const ds = e.s - playerS;
      if (ds < -10 || ds > 145) continue;
      sampleRelativeRoadOffset(e.s, playerS, biome, road);
      const cx = road.x - playerX + e.x;
      const cy = road.y;
      const cz = -ds;
      const yaw = Math.atan2(road.dx, 1);

      switch (e.kind) {
        case 'coin': {
          if (coinN >= 96) break;
          const bob = Math.sin(timeSec * 2.8 + e.phase) * 0.08;
          d.position.set(cx, cy + e.y + bob, cz);
          d.rotation.set(0, timeSec * 3.2 + e.phase, 0);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          this.coins.setMatrixAt(coinN++, d.matrix);
          break;
        }
        case 'nitro':
        case 'shield':
        case 'repair': {
          const bob = Math.sin(timeSec * 2.4 + e.phase) * 0.12;
          const pulse = 1 + Math.sin(timeSec * 4.2 + e.phase) * 0.07;
          d.position.set(cx, cy + e.y + bob, cz);
          // Face the rider with a gentle sway so each icon silhouette stays readable.
          d.rotation.set(0, Math.sin(timeSec * 1.7 + e.phase) * 0.42, Math.sin(timeSec * 2.1 + e.phase) * 0.1);
          d.scale.set(pulse, pulse, pulse);
          d.updateMatrix();
          if (e.kind === 'nitro') {
            if (nitroN >= 16) break;
            this.pickNitro.setMatrixAt(nitroN++, d.matrix);
          } else if (e.kind === 'shield') {
            if (shieldN >= 16) break;
            this.pickShield.setMatrixAt(shieldN++, d.matrix);
          } else {
            if (repairN >= 16) break;
            this.pickRepair.setMatrixAt(repairN++, d.matrix);
          }
          break;
        }
        case 'cone': {
          if (coneN >= 48) break;
          d.position.set(cx, cy, cz);
          d.rotation.set(0, e.phase, 0);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          this.cones.setMatrixAt(coneN++, d.matrix);
          break;
        }
        case 'barricade': {
          if (barN >= 24) break;
          d.position.set(cx, cy, cz);
          d.rotation.set(0, yaw, 0);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          this.barricades.setMatrixAt(barN++, d.matrix);
          break;
        }
        case 'debris': {
          if (debrisN >= 32) break;
          d.position.set(cx, cy + 0.24, cz);
          d.rotation.set(e.phase * 0.3, e.phase, 0.2);
          d.scale.set(1.12, 0.55, 0.92);
          d.updateMatrix();
          this.debris.setMatrixAt(debrisN++, d.matrix);
          break;
        }
        case 'ramp': {
          if (rampN >= 6) break;
          d.position.set(cx, cy, cz);
          d.rotation.set(0, yaw, 0);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          this.ramps.setMatrixAt(rampN++, d.matrix);
          break;
        }
        case 'crosswalk': {
          if (crossN >= 2) break;
          d.position.set(cx, cy + 0.045, cz);
          d.rotation.set(-Math.PI / 2, 0, 0);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          this.crosswalks.setMatrixAt(crossN++, d.matrix);
          // Flashing amber beacons on both shoulders
          const blink = Math.floor(timeSec * 4.2 + e.phase) % 2 === 0;
          const bCol = blink ? '#ffb703' : '#4d3600';
          for (const side of [-1, 1]) {
            if (beaconN >= 6) break;
            d.position.set(cx + side * (ROAD_HALF_WIDTH + 0.62), cy, cz);
            d.rotation.set(0, yaw, 0);
            d.scale.set(1, 1, 1);
            d.updateMatrix();
            this.beacons.setMatrixAt(beaconN, d.matrix);
            this.beacons.setColorAt(beaconN, this.colorTmp.set(bCol));
            beaconN++;
          }
          break;
        }
        case 'pedestrian': {
          if (pedN >= 16) break;
          const stride = Math.abs(Math.sin(timeSec * 6.4 + e.phase)) * 0.045;
          d.position.set(cx, cy + stride, cz);
          d.rotation.set(0, e.vx >= 0 ? -Math.PI / 2 : Math.PI / 2, Math.sin(timeSec * 6.4 + e.phase) * 0.04);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          this.peds.setMatrixAt(pedN++, d.matrix);
          break;
        }
        case 'drone': {
          if (droneN >= 24) break;
          const locked = state.lockActive && state.lockId === e.id;
          const bob = Math.sin(timeSec * 2.6 + e.phase) * 0.14;
          const banking = Math.sin(timeSec * 1.5 + e.phase) * 0.14;
          const scale = locked ? 1.12 : 1;
          const bodyGeo = buildDroneBodyGeometry(e.variant);
          d.position.set(cx, cy + e.y + bob, cz);
          d.rotation.set(0, yaw, banking);
          d.scale.set(scale, scale, scale);
          d.updateMatrix();
          this.droneBodies.setMatrixAt(droneN, d.matrix);

          // Variant-colored eye: charge state + lock + hitFlash
          let eyeHex = '#ff3b30'; // default: scout red
          if (e.hitFlash > 0) eyeHex = '#ffffff';
          else if (e.chargeTimer < 0.55) {
            // Firing/charging phase: pulse orange-yellow for all variants
            eyeHex = Math.floor(timeSec * 12) % 2 === 0 ? '#ffb703' : '#ff3b30';
          } else if (locked) {
            // Locked: show variant-specific lock color
            eyeHex = e.variant === 'gunship' ? '#ff6b5e' : e.variant === 'mortar' ? '#fbbf24' : '#ff6b5e';
          }
          this.droneEyes.setMatrixAt(eyeN, d.matrix);
          this.droneEyes.setColorAt(eyeN, this.colorTmp.set(eyeHex));
          droneN++;
          eyeN++;
          break;
        }
      }
    }

    // --- Transient FX (bolts + pops) ---
    let fxN = 0;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.bolts.splice(i, 1);
        continue;
      }
      const ds0 = b.s0 - playerS;
      const ds1 = b.s1 - playerS;
      if (ds1 < -12 || ds0 > 150) continue;
      sampleRelativeRoadOffset(b.s0, playerS, biome, road);
      const x0 = road.x - playerX + b.x0, y0 = road.y + b.y0, z0 = -ds0;
      sampleRelativeRoadOffset(b.s1, playerS, biome, road);
      const x1 = road.x - playerX + b.x1, y1 = road.y + b.y1, z1 = -ds1;
      const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5, mz = (z0 + z1) * 0.5;
      const len = Math.max(0.6, Math.hypot(x1 - x0, y1 - y0, z1 - z0));
      d.position.set(mx, my, mz);
      d.up.set(0, 1, 0);
      d.lookAt(x1, y1, z1);
      d.scale.set(b.thick * 1.6, b.thick * 1.6, len);
      d.updateMatrix();
      if (fxN < 160) {
        this.fxMesh.setMatrixAt(fxN, d.matrix);
        this.fxMesh.setColorAt(fxN, b.color);
        fxN++;
      }
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pops.splice(i, 1);
        continue;
      }
      p.s += p.vs * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 7.5 * dt;
      if (p.y < 0.05) p.y = 0.05;
      const k = Math.max(0.05, p.life / p.maxLife);
      const dsP = p.s - playerS;
      if (dsP < -8 || dsP > 90) continue;
      sampleRelativeRoadOffset(p.s, playerS, biome, road);
      d.position.set(road.x - playerX + p.x, road.y + p.y, -dsP);
      d.rotation.set(p.life * 6, p.life * 4, 0);
      d.scale.set(p.size * k, p.size * k, p.size * k);
      d.updateMatrix();
      if (fxN < 160) {
        this.fxMesh.setMatrixAt(fxN, d.matrix);
        this.fxMesh.setColorAt(fxN, p.color);
        fxN++;
      }
    }

    this.coins.count = coinN;
    this.pickNitro.count = nitroN;
    this.pickShield.count = shieldN;
    this.pickRepair.count = repairN;
    this.cones.count = coneN;
    this.barricades.count = barN;
    this.debris.count = debrisN;
    this.ramps.count = rampN;
    this.crosswalks.count = crossN;
    this.beacons.count = beaconN;
    this.peds.count = pedN;
    this.droneBodies.count = droneN;
    this.droneEyes.count = eyeN;
    this.fxMesh.count = fxN;

    this.coins.instanceMatrix.needsUpdate = true;
    for (const m of [
      this.pickNitro, this.pickShield, this.pickRepair, this.cones, this.barricades, this.debris, this.ramps, this.crosswalks,
      this.beacons, this.peds, this.droneBodies, this.droneEyes, this.fxMesh
    ]) {
      m.instanceMatrix.needsUpdate = true;
    }
    if (this.beacons.instanceColor) this.beacons.instanceColor.needsUpdate = true;
    if (this.droneEyes.instanceColor) this.droneEyes.instanceColor.needsUpdate = true;
    if (this.fxMesh.instanceColor) this.fxMesh.instanceColor.needsUpdate = true;
    void LANE_CENTERS;
  }
}
