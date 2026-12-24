import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BiomeId, TimeMood, WeatherId } from '../core/types';
import { BIOME_VISUALS, MOOD_VISUALS } from './palette';
import { ROAD_HALF_WIDTH, sampleRelativeRoadOffset, type RoadSample } from './road-math';
import { createFacadeTextures, createGlowTexture, createSkyTexture } from './visuals';

export { BIOME_VISUALS, MOOD_VISUALS, type BiomeVisualConfig, type MoodVisualConfig } from './palette';

function hash01(n: number): number {
  return Math.abs(Math.sin(n * 12.9898 + 78.233) * 43758.5453) % 1;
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

function trs(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
}

// Cached pedestrian palette colours (avoid per-frame THREE.Color allocations)
const PED_JACKETS = ['#eab308', '#2563eb', '#a855f7', '#0f766e'].map(c => new THREE.Color(c));
const PED_SKINS = ['#8b5e45', '#c58c68', '#e2b08a'].map(c => new THREE.Color(c));
const PED_HAIRS = ['#1c1613', '#3b2a1e'].map(c => new THREE.Color(c));
const PED_TROUSERS = ['#263247', '#3a3f4b'].map(c => new THREE.Color(c));

export class SceneryManager {
  public readonly group = new THREE.Group();
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private currentBiome: BiomeId = 'highway';
  private currentMood: TimeMood = 'morning';
  private currentWeather: WeatherId = 'dry';
  private propCountPerSide = 22;
  private weatherCount = 280;

  // Vegetation
  private trunks: THREE.InstancedMesh;
  private canopyConifer: THREE.InstancedMesh;
  private canopyBroadleaf: THREE.InstancedMesh;
  private snowCaps: THREE.InstancedMesh;

  // City
  private buildings: THREE.InstancedMesh;
  private facadeMat: THREE.MeshStandardMaterial;
  private neonSigns: THREE.InstancedMesh;
  private neonColors: string[] = ['#ff3b6b', '#22d3ee', '#fbbf24', '#a78bfa', '#34d399', '#fb7185', '#60a5fa'];

  // Desert
  private rocks: THREE.InstancedMesh;
  private mesas: THREE.InstancedMesh;
  private cacti: THREE.InstancedMesh;
  private cactusCount: number;

  // Streetlamps
  private lampPosts: THREE.InstancedMesh;
  private lampHeads: THREE.InstancedMesh;
  private lampGlows: THREE.InstancedMesh;

  // Horizon
  private mountains: THREE.InstancedMesh;
  private mountainCaps: THREE.InstancedMesh;

  // Weather / effects
  private rainMesh: THREE.InstancedMesh;
  private sparksMesh: THREE.InstancedMesh;
  private ghostGroup: THREE.Group;

  // Pedestrians
  private pedestrians: THREE.Group;
  private humanTorso: THREE.InstancedMesh;
  private humanHead: THREE.InstancedMesh;
  private humanHair: THREE.InstancedMesh;
  private humanLegs: THREE.InstancedMesh;
  private humanArms: THREE.InstancedMesh;

  private readonly maxProps = 84;
  private readonly maxPoles = 28;
  private readonly maxWeather = 840;
  private readonly maxSparks = 28;
  private readonly maxHumans = 18;
  private readonly maxMountains = 16;

  private readonly sparkLife = new Float32Array(28);
  private readonly sparkPos = new Float32Array(28 * 3);
  private readonly sparkVel = new Float32Array(28 * 3);
  private readonly weatherOffsets = new Float32Array(840 * 3);
  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();
  private readonly tmpSample: RoadSample = { x: 0, y: 0, dx: 0, dy: 0 };
  private timeSec = 0;

  constructor() {
    // ---- Sky dome ----
    const skyTex = createSkyTexture('morning', 'highway');
    this.skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(430, 32, 16), this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.group.add(this.skyMesh);

    // ---- Vegetation (trunks + conifer cones + broadleaf crowns + snow caps) ----
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a4130', roughness: 0.95, metalness: 0 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#2f6b3a', roughness: 0.9, metalness: 0, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f4f9ff', roughness: 0.85, metalness: 0 });
    const propCap = this.maxProps * 2;
    this.trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.28, 2.8, 6), trunkMat, propCap);
    this.canopyConifer = new THREE.InstancedMesh(new THREE.ConeGeometry(2.05, 5.2, 7), foliageMat, propCap);
    this.canopyBroadleaf = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), foliageMat, propCap);
    this.snowCaps = new THREE.InstancedMesh(new THREE.ConeGeometry(1.25, 1.9, 7), snowMat, propCap);

    // ---- City buildings + neon signs ----
    const facade = createFacadeTextures();
    this.facadeMat = new THREE.MeshStandardMaterial({
      map: facade.map,
      emissiveMap: facade.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.15,
      roughness: 0.74,
      metalness: 0.12,
      envMapIntensity: 0.6
    });
    this.buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.facadeMat, propCap);
    this.neonSigns = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      propCap
    );

    // ---- Desert rocks, mesas, cacti ----
    const rockMat = new THREE.MeshStandardMaterial({ color: '#9a5f3a', roughness: 0.96, flatShading: true });
    const mesaMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
    const cactusMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, propCap);
    // Layered stratified butte: broad talus skirt + sheer banded cliffs + flat caprock
    const mesaParts = [
      { geo: new THREE.CylinderGeometry(3.5, 4.4, 1.5, 7), color: '#b06a42', matrix: trs(0, 0.75, 0) },
      { geo: new THREE.CylinderGeometry(2.9, 3.25, 1.7, 7), color: '#9d5a39', matrix: trs(0, 2.3, 0, 0, 0.22, 0) },
      { geo: new THREE.CylinderGeometry(2.65, 2.85, 1.1, 7), color: '#c07a4e', matrix: trs(0, 3.65, 0, 0, 0.44, 0) },
      { geo: new THREE.CylinderGeometry(2.3, 2.45, 0.65, 7), color: '#8f5234', matrix: trs(0, 4.5, 0, 0, 0.1, 0) }
    ];
    this.mesas = new THREE.InstancedMesh(mergeColored(mesaParts), mesaMat, propCap);
    const cactusParts = [
      { geo: new THREE.CylinderGeometry(0.22, 0.28, 2.8, 7), color: '#3f7a45', matrix: trs(0, 1.4, 0) },
      { geo: new THREE.SphereGeometry(0.24, 7, 5), color: '#3f7a45', matrix: trs(0, 2.8, 0) },
      { geo: new THREE.CylinderGeometry(0.12, 0.14, 1.0, 6), color: '#39703f', matrix: trs(0.42, 1.75, 0, 0, 0, -Math.PI / 2) },
      { geo: new THREE.CylinderGeometry(0.12, 0.13, 0.75, 6), color: '#3f7a45', matrix: trs(0.86, 2.05, 0) },
      { geo: new THREE.CylinderGeometry(0.11, 0.13, 0.8, 6), color: '#39703f', matrix: trs(-0.38, 1.45, 0, 0, 0, Math.PI / 2) },
      { geo: new THREE.CylinderGeometry(0.11, 0.12, 0.6, 6), color: '#3f7a45', matrix: trs(-0.76, 1.72, 0) }
    ];
    this.cacti = new THREE.InstancedMesh(mergeColored(cactusParts), cactusMat, propCap);
    this.cactusCount = 0;

    // ---- Streetlights (merged colored geometry: pole + arm) ----
    const lampParts = [
      { geo: new THREE.CylinderGeometry(0.09, 0.14, 7.8, 6), color: '#4b5563', matrix: trs(0, 3.9, 0) },
      { geo: new THREE.BoxGeometry(1.8, 0.09, 0.11), color: '#4b5563', matrix: trs(0.88, 7.68, 0, 0, 0, 0.08) },
      { geo: new THREE.BoxGeometry(0.95, 0.15, 0.34), color: '#66707e', matrix: trs(1.68, 7.56, 0) }
    ];
    this.lampPosts = new THREE.InstancedMesh(
      mergeColored(lampParts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.5 }),
      this.maxPoles
    );
    this.lampHeads = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.82, 0.10, 0.26),
      new THREE.MeshBasicMaterial({ color: '#ffe7ad', toneMapped: false }),
      this.maxPoles
    );
    const glowTex = createGlowTexture('#ffe2a6');
    this.lampGlows = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(3.6, 3.6),
      new THREE.MeshBasicMaterial({
        map: glowTex, transparent: true, opacity: 0.62, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide
      }),
      this.maxPoles
    );

    // ---- Horizon mountains ----
    this.mountains = new THREE.InstancedMesh(
      new THREE.ConeGeometry(52, 72, 7, 2),
      new THREE.MeshStandardMaterial({ color: '#3c5068', roughness: 1, flatShading: true }),
      this.maxMountains
    );
    this.mountainCaps = new THREE.InstancedMesh(
      new THREE.ConeGeometry(19, 27, 7),
      new THREE.MeshStandardMaterial({ color: '#eef4fb', roughness: 0.9, flatShading: true }),
      this.maxMountains
    );

    // ---- Pedestrians (articulated human silhouettes with jackets/hair) ----
    this.pedestrians = new THREE.Group();
    const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#c58c68', roughness: 0.86 });
    const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    const trouserMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.humanTorso = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.185, 0.42, 2, 6), torsoMat, this.maxHumans);
    this.humanHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.135, 9, 7), skinMat, this.maxHumans);
    this.humanHair = new THREE.InstancedMesh(new THREE.SphereGeometry(0.138, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat, this.maxHumans);
    this.humanLegs = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.072, 0.68, 1, 5), trouserMat, this.maxHumans * 2);
    this.humanArms = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.058, 0.50, 1, 5), torsoMat, this.maxHumans * 2);
    for (const mesh of [this.humanTorso, this.humanHead, this.humanHair, this.humanLegs, this.humanArms]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.pedestrians.add(mesh);
    }

    // ---- Weather particles ----
    // Camera-facing quads: 2 triangles per drop instead of 12 (saves ~8k tris on Low)
    this.rainMesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.05, 1.05),
      new THREE.MeshBasicMaterial({ color: '#d8eeff', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
      this.maxWeather
    );
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    for (let i = 0; i < this.maxWeather; i++) {
      this.weatherOffsets[i * 3] = (Math.random() - 0.5) * 28;
      this.weatherOffsets[i * 3 + 1] = Math.random() * 14;
      this.weatherOffsets[i * 3 + 2] = -Math.random() * 58;
    }

    // ---- Scrape sparks ----
    this.sparksMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.38),
      new THREE.MeshBasicMaterial({ color: '#ffb703', toneMapped: false }),
      this.maxSparks
    );
    this.sparksMesh.frustumCulled = false;

    // ---- Ghost rider ----
    this.ghostGroup = new THREE.Group();
    const gMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.38, depthWrite: false });
    const gBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.0, 4, 8), gMat);
    gBody.position.y = 0.9;
    const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), gMat);
    gHead.position.set(0, 1.56, -0.06);
    const gTail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.09), new THREE.MeshBasicMaterial({ color: '#67e8f9' }));
    gTail.position.set(0, 0.82, 0.98);
    this.ghostGroup.add(gBody, gHead, gTail);
    this.ghostGroup.visible = false;

    for (const m of [
      this.trunks, this.canopyConifer, this.canopyBroadleaf, this.snowCaps,
      this.buildings, this.neonSigns, this.rocks, this.mesas, this.cacti,
      this.lampPosts, this.lampHeads, this.lampGlows, this.mountains, this.mountainCaps,
      this.rainMesh, this.sparksMesh
    ]) {
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    }
    this.group.add(this.ghostGroup, this.pedestrians);
  }

  public applyTheme(
    scene: THREE.Scene,
    sun: THREE.DirectionalLight,
    hemi: THREE.HemisphereLight,
    biome: BiomeId,
    mood: TimeMood,
    weather: WeatherId,
    propsPerSide: number,
    weatherCount: number
  ): void {
    this.currentBiome = biome;
    this.currentMood = mood;
    this.currentWeather = weather;
    this.propCountPerSide = Math.min(42, propsPerSide);
    this.weatherCount = Math.min(this.maxWeather, weatherCount);

    const bv = BIOME_VISUALS[biome];
    const mv = MOOD_VISUALS[mood];

    // New procedural sky dome map
    const oldMap = this.skyMat.map;
    this.skyMat.map = createSkyTexture(mood, biome);
    this.skyMat.needsUpdate = true;
    if (oldMap) oldMap.dispose();

    // Fog & lighting
    const fogFar = weather === 'snow' ? 135 : weather === 'rain' ? 165 : mv.isNight ? 200 : 290;
    const fogNear = weather === 'snow' ? 24 : weather === 'rain' ? 34 : mv.isNight ? 44 : 80;
    const fogColor = weather === 'rain'
      ? new THREE.Color(mv.fogColor).multiplyScalar(0.72)
      : weather === 'snow'
        ? new THREE.Color('#b9ccde')
        : new THREE.Color(mv.fogColor);
    scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);
    scene.background = fogColor;

    sun.color.set(mv.sunColor);
    sun.intensity = mv.sunIntensity * (weather === 'dry' ? 1 : 0.7);
    sun.position.set(mv.sunPos[0], mv.sunPos[1], mv.sunPos[2]);
    hemi.color.set(mv.hemiSky);
    hemi.groundColor.set(bv.groundColor);
    hemi.intensity = mv.hemiIntensity;

    // Visibility per biome family
    const hasTrees = biome === 'highway' || biome === 'winter';
    const isCity = biome === 'city';
    const isDesert = biome === 'desert';
    this.trunks.visible = hasTrees;
    this.canopyConifer.visible = hasTrees;
    this.canopyBroadleaf.visible = biome === 'highway';
    this.snowCaps.visible = biome === 'winter' || weather === 'snow';
    this.buildings.visible = isCity;
    this.neonSigns.visible = isCity;
    this.rocks.visible = isDesert;
    this.mesas.visible = isDesert;
    this.cacti.visible = isDesert;
    this.pedestrians.visible = isCity || biome === 'highway';
    this.mountainCaps.visible = biome !== 'desert' && biome !== 'city';

    // Material colour adaptations
    (this.canopyConifer.material as THREE.MeshStandardMaterial).color.set(
      biome === 'winter' ? '#2b5a4a' : '#2f6b3a'
    );
    (this.canopyBroadleaf.material as THREE.MeshStandardMaterial).color.set('#3c7a3a');
    (this.mountains.material as THREE.MeshStandardMaterial).color.set(bv.mountainColor);
    (this.mountains.material as THREE.MeshStandardMaterial).roughness = 1;
    this.facadeMat.emissiveIntensity = mv.isNight ? 2.3 : mood === 'sunset' ? 1.15 : 0.18;
    this.facadeMat.map!.needsUpdate = true;

    // Streetlights & glow
    this.lampPosts.visible = true;
    this.lampHeads.visible = true;
    this.lampGlows.visible = mv.isNight || mood === 'sunset' || weather !== 'dry';
    const glowMat = this.lampGlows.material as THREE.MeshBasicMaterial;
    glowMat.opacity = mv.isNight ? 0.72 : 0.3;
    (this.lampHeads.material as THREE.MeshBasicMaterial).color.set(mv.isNight ? '#ffe9b0' : mood === 'sunset' ? '#ffd79a' : '#d8e0ea');

    // Weather
    this.rainMesh.visible = weather !== 'dry';
    const wMat = this.rainMesh.material as THREE.MeshBasicMaterial;
    if (weather === 'snow') {
      wMat.color.set('#f8fafc');
      wMat.opacity = 0.82;
    } else {
      wMat.color.set('#cfe8ff');
      wMat.opacity = 0.58;
    }
  }

  public emitSparks(worldX: number, worldY: number, worldZ: number, dirX: number): void {
    for (let i = 0; i < this.maxSparks; i++) {
      if (this.sparkLife[i] <= 0) {
        this.sparkLife[i] = 0.25 + Math.random() * 0.22;
        this.sparkPos[i * 3] = worldX;
        this.sparkPos[i * 3 + 1] = worldY;
        this.sparkPos[i * 3 + 2] = worldZ;
        this.sparkVel[i * 3] = dirX * (2 + Math.random() * 5);
        this.sparkVel[i * 3 + 1] = 1.5 + Math.random() * 4;
        this.sparkVel[i * 3 + 2] = 6 + Math.random() * 14;
      }
    }
  }

  public setGhostPose(visible: boolean, relX: number, relY: number, relZ: number): void {
    this.ghostGroup.visible = visible;
    if (visible) {
      this.ghostGroup.position.set(relX, relY, relZ);
    }
  }

  public update(playerS: number, playerX: number, speedMs: number, dt: number): void {
    this.timeSec += dt;
    const d = this.dummy;
    const biome = this.currentBiome;
    const mood = this.currentMood;
    const weather = this.currentWeather;
    const totalProps = Math.min(this.maxProps, this.propCountPerSide * 2);

    // ---------------- Vegetation ----------------
    if (this.trunks.visible) {
      const spacing = 13;
      const baseRow = Math.floor(playerS / spacing) - 1;
      let trunkCount = 0, coniferCount = 0, broadleafCount = 0, capCount = 0;
      for (let i = 0; i < totalProps; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const h = hash01(i * 3.7 + Math.floor(playerS / spacing));
        const sWorld = (baseRow + row) * spacing + h * 4.2;
        const ds = sWorld - playerS;
        if (ds < -24 || ds > 300) continue;
        sampleRelativeRoadOffset(sWorld, playerS, biome, this.tmpSample);
        const lat = ROAD_HALF_WIDTH + 5.2 + h * 15;
        const sc = (biome === 'winter' ? 0.95 : 0.8) + hash01(i * 9.1 + 3) * 0.95;
        const px = this.tmpSample.x - playerX + side * lat;
        const py = this.tmpSample.y;

        d.position.set(px, py + 1.4 * sc, -ds);
        d.rotation.set(0, h * 6.28, 0);
        d.scale.set(sc, sc, sc);
        d.updateMatrix();
        this.trunks.setMatrixAt(trunkCount++, d.matrix);

        const isConifer = biome === 'winter' ? hash01(i * 5.3) < 0.86 : hash01(i * 5.3) < 0.52;
        if (isConifer && this.canopyConifer.visible) {
          d.position.set(px, py + 4.4 * sc, -ds);
          d.rotation.set(0, h * 6.28, 0);
          d.scale.set(sc, sc, sc);
          d.updateMatrix();
          this.canopyConifer.setMatrixAt(coniferCount++, d.matrix);
          if (this.snowCaps.visible && (biome === 'winter' || hash01(i * 7.7) < 0.55)) {
            d.position.set(px, py + 6.05 * sc, -ds);
            d.scale.set(sc, sc, sc);
            d.updateMatrix();
            this.snowCaps.setMatrixAt(capCount++, d.matrix);
          }
        } else if (this.canopyBroadleaf.visible) {
          d.position.set(px, py + 4.05 * sc, -ds);
          d.rotation.set(h * 2, h * 6.28, 0);
          d.scale.set(2.25 * sc, 1.95 * sc, 2.25 * sc);
          d.updateMatrix();
          this.canopyBroadleaf.setMatrixAt(broadleafCount++, d.matrix);
        }
      }
      this.trunks.count = trunkCount;
      this.canopyConifer.count = coniferCount;
      this.canopyBroadleaf.count = broadleafCount;
      this.snowCaps.count = capCount;
      this.trunks.instanceMatrix.needsUpdate = true;
      this.canopyConifer.instanceMatrix.needsUpdate = true;
      this.canopyBroadleaf.instanceMatrix.needsUpdate = true;
      this.snowCaps.instanceMatrix.needsUpdate = true;
    }

    // ---------------- City buildings + neon ----------------
    if (this.buildings.visible) {
      const spacing = 17;
      const baseRow = Math.floor(playerS / spacing) - 1;
      let bCount = 0, nCount = 0;
      const palette = ['#dbe4f0', '#c3cedd', '#aebdd1', '#8fa3bc', '#e4d6c4', '#b9c5d4', '#7f93ac', '#cfd8e6'];
      for (let i = 0; i < totalProps; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const h = hash01(i * 2.3 + Math.floor(playerS / spacing) * 0.7);
        const sWorld = (baseRow + row) * spacing + h * 4;
        const ds = sWorld - playerS;
        if (ds < -34 || ds > 330) continue;
        sampleRelativeRoadOffset(sWorld, playerS, biome, this.tmpSample);
        const near = row % 2 === 0;
        const lat = ROAD_HALF_WIDTH + (near ? 11 + h * 7 : 27 + h * 14);
        const w = 8.5 + hash01(i * 6.1 + 1) * 7;
        const dp = 9 + hash01(i * 8.9 + 2) * 8;
        const ht = (near ? 17 : 26) + hash01(i * 4.7 + 4) * (near ? 30 : 46);
        const px = this.tmpSample.x - playerX + side * (lat + w * 0.5);
        const py = this.tmpSample.y;
        d.position.set(px, py + ht * 0.5 - 0.2, -ds);
        d.rotation.set(0, 0, 0);
        d.scale.set(w, ht, dp);
        d.updateMatrix();
        this.buildings.setMatrixAt(bCount, d.matrix);
        this.colorTmp.set(palette[Math.floor(hash01(i * 11.3 + Math.floor(playerS / spacing)) * palette.length) % palette.length]);
        this.buildings.setColorAt(bCount, this.colorTmp);
        bCount++;

        // Neon sign boards on near buildings facing the road
        if (near && hash01(i * 13.7 + 7) < 0.62 && nCount < totalProps) {
          const signW = 4.2 + hash01(i * 17.3) * 2.5;
          const signH = 0.9 + hash01(i * 19.1) * 0.9;
          const sx = this.tmpSample.x - playerX + side * (ROAD_HALF_WIDTH + 10.2);
          const sy = py + 5.5 + hash01(i * 23.9) * 12;
          d.position.set(sx, sy, -ds + (side < 0 ? 0.4 : -0.4));
          d.rotation.set(0, Math.PI / 2, 0);
          d.scale.set(0.16, signH, signW);
          d.updateMatrix();
          this.neonSigns.setMatrixAt(nCount, d.matrix);
          this.colorTmp.set(this.neonColors[Math.floor(hash01(i * 29.3) * this.neonColors.length) % this.neonColors.length]);
          this.neonSigns.setColorAt(nCount, this.colorTmp);
          nCount++;
        }
      }
      this.buildings.count = bCount;
      this.neonSigns.count = nCount;
      this.buildings.instanceMatrix.needsUpdate = true;
      this.neonSigns.instanceMatrix.needsUpdate = true;
      if (this.buildings.instanceColor) this.buildings.instanceColor.needsUpdate = true;
      if (this.neonSigns.instanceColor) this.neonSigns.instanceColor.needsUpdate = true;
    }

    // ---------------- Desert rocks / mesas / cacti ----------------
    if (this.rocks.visible) {
      const spacing = 13;
      const baseRow = Math.floor(playerS / spacing) - 1;
      let rockCount = 0, mesaCount = 0, cactusCount = 0;
      for (let i = 0; i < totalProps; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const h = hash01(i * 4.1 + Math.floor(playerS / spacing));
        const sWorld = (baseRow + row) * spacing + h * 5;
        const ds = sWorld - playerS;
        if (ds < -28 || ds > 320) continue;
        sampleRelativeRoadOffset(sWorld, playerS, biome, this.tmpSample);
        const px0 = this.tmpSample.x - playerX;
        const py = this.tmpSample.y;
        const kind = i % 4;
        if (kind <= 1) {
          // Cactus near shoulder
          const csc = 0.75 + h * 0.7;
          d.position.set(px0 + side * (ROAD_HALF_WIDTH + 4.4 + h * 5), py, -ds);
          d.rotation.set(0, h * 6.28, 0);
          d.scale.set(csc, csc, csc);
          d.updateMatrix();
          this.cacti.setMatrixAt(cactusCount++, d.matrix);
        } else if (kind === 2) {
          // Half-buried desert boulder beside the shoulder
          const rsc = 1.1 + h * 2.2;
          d.position.set(px0 + side * (ROAD_HALF_WIDTH + 9 + h * 18), py + rsc * 0.5, -ds);
          d.rotation.set(h * 2, h * 6.28, h * 1.3);
          d.scale.set(rsc * 1.3, rsc * 0.9, rsc);
          d.updateMatrix();
          this.rocks.setMatrixAt(rockCount++, d.matrix);
        } else {
          // Grounded layered mesa set back from the road (never looming overhead)
          const msc = 1.5 + h * 2.3;
          d.position.set(px0 + side * (ROAD_HALF_WIDTH + 42 + h * 56), py - 0.25, -ds - 24);
          d.rotation.set(0, h * 6.28, 0);
          d.scale.set(msc, msc * (1.5 + hash01(i * 7.3) * 1.25), msc);
          d.updateMatrix();
          this.mesas.setMatrixAt(mesaCount++, d.matrix);
        }
      }
      this.rocks.count = rockCount;
      this.mesas.count = mesaCount;
      this.cacti.count = cactusCount;
      this.cactusCount = cactusCount;
      this.rocks.instanceMatrix.needsUpdate = true;
      this.mesas.instanceMatrix.needsUpdate = true;
      this.cacti.instanceMatrix.needsUpdate = true;
    }

    // ---------------- Pedestrians ----------------
    if (this.pedestrians.visible) {
      const city = biome === 'city';
      const maxPeople = city ? this.maxHumans : 6;
      const spacing = 37;
      const basePerson = Math.floor(playerS / spacing) - 1;
      let person = 0;
      const walkPhase = this.timeSec * 5.2;
      for (let row = 0; row < Math.ceil(maxPeople / 2); row++) {
        for (const side of [-1, 1] as const) {
          if (person >= maxPeople) break;
          const seed = basePerson + row;
          const h = hash01(seed * 91.17 + side * 31.4);
          const h2 = hash01(seed * 37.3 + side * 17.1);
          const sWorld = seed * spacing + 12 + h * 13;
          const ds = sWorld - playerS;
          if (ds < -30 || ds > 220) { continue; }
          sampleRelativeRoadOffset(sWorld, playerS, biome, this.tmpSample);
          const lat = ROAD_HALF_WIDTH + (city ? 3.8 + h2 * 2.4 : 6.6 + h2 * 3.2);
          const x = this.tmpSample.x - playerX + side * lat;
          const y = this.tmpSample.y;
          const yaw = Math.atan2(this.tmpSample.dx, 1) + (h > 0.5 ? Math.PI : 0);
          const worker = !city && h2 > 0.45;
          const shirt = PED_JACKETS[worker ? 0 : h2 > 0.66 ? 1 : h2 > 0.33 ? 2 : 3];
          const skin = PED_SKINS[h2 > 0.66 ? 0 : h2 > 0.33 ? 1 : 2];
          const hair = PED_HAIRS[h > 0.5 ? 0 : 1];
          const trousers = PED_TROUSERS[h > 0.5 ? 0 : 1];
          const swing = Math.sin(walkPhase + seed * 0.7 + side) * 0.34;
          this.humanTorso.setColorAt(person, shirt);
          this.humanArms.setColorAt(person * 2, shirt);
          this.humanArms.setColorAt(person * 2 + 1, shirt);
          this.humanHead.setColorAt(person, skin);
          this.humanHair.setColorAt(person, hair);
          this.humanLegs.setColorAt(person * 2, trousers);
          this.humanLegs.setColorAt(person * 2 + 1, trousers);
          d.position.set(x, y + 0.99, -ds);
          d.rotation.set(0, yaw, (h - 0.5) * 0.1);
          d.scale.set(1, 1, 1);
          d.updateMatrix();
          this.humanTorso.setMatrixAt(person, d.matrix);
          d.position.set(x, y + 1.43, -ds);
          d.rotation.set(0, yaw, 0);
          d.updateMatrix();
          this.humanHead.setMatrixAt(person, d.matrix);
          d.position.set(x, y + 1.465, -ds);
          d.updateMatrix();
          this.humanHair.setMatrixAt(person, d.matrix);
          for (let leg = 0; leg < 2; leg++) {
            const legSign = leg === 0 ? -1 : 1;
            d.position.set(x + legSign * 0.105, y + 0.47, -ds);
            d.rotation.set(swing * legSign, yaw, legSign * 0.035);
            d.updateMatrix();
            this.humanLegs.setMatrixAt(person * 2 + leg, d.matrix);
            d.position.set(x + (leg ? 0.205 : -0.205), y + 1.0, -ds);
            d.rotation.set(-swing * legSign * 0.8, yaw, (leg ? 1 : -1) * 0.12);
            d.updateMatrix();
            this.humanArms.setMatrixAt(person * 2 + leg, d.matrix);
          }
          person++;
        }
      }
      this.humanTorso.count = this.humanHead.count = this.humanHair.count = person;
      this.humanLegs.count = this.humanArms.count = person * 2;
      for (const mesh of [this.humanTorso, this.humanHead, this.humanHair, this.humanLegs, this.humanArms]) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }

    // ---------------- Streetlights ----------------
    const poleSpacing = 26;
    const poleBase = Math.floor(playerS / poleSpacing);
    const activePoles = Math.min(this.maxPoles, 16);
    for (let i = 0; i < activePoles; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const sWorld = (poleBase + Math.floor(i / 2)) * poleSpacing;
      const ds = sWorld - playerS;
      sampleRelativeRoadOffset(sWorld, playerS, biome, this.tmpSample);
      const px = this.tmpSample.x - playerX + side * (ROAD_HALF_WIDTH + 1.15);
      const py = this.tmpSample.y;
      const rotY = side < 0 ? 0 : Math.PI;
      d.position.set(px, py, -ds);
      d.rotation.set(0, rotY, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.lampPosts.setMatrixAt(i, d.matrix);

      const armDir = side < 0 ? 1 : -1;
      d.position.set(px + armDir * 1.68, py + 7.49, -ds);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      this.lampHeads.setMatrixAt(i, d.matrix);

      d.position.set(px + armDir * 1.68, py + 7.4, -ds);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.lampGlows.setMatrixAt(i, d.matrix);
    }
    this.lampPosts.count = activePoles;
    this.lampHeads.count = activePoles;
    this.lampGlows.count = activePoles;
    this.lampPosts.instanceMatrix.needsUpdate = true;
    this.lampHeads.instanceMatrix.needsUpdate = true;
    this.lampGlows.instanceMatrix.needsUpdate = true;

    // ---------------- Mountains ----------------
    const hasCaps = this.mountainCaps.visible;
    for (let i = 0; i < this.maxMountains; i++) {
      const ang = (i / this.maxMountains) * Math.PI * 2;
      const dist = 290 + (i % 3) * 28;
      const x = Math.cos(ang) * dist * 0.92 - playerX * 0.14;
      const z = -Math.abs(Math.sin(ang)) * dist - 100;
      const sc = 0.85 + (i % 5) * 0.26;
      const sy = 0.75 + (i % 4) * 0.28;
      const baseY = 14 + (i % 3) * 7;
      d.position.set(x, baseY + 36 * sy, z);
      d.rotation.set(0, i * 0.7, 0);
      d.scale.set(sc * 1.35, sy, sc);
      d.updateMatrix();
      this.mountains.setMatrixAt(i, d.matrix);

      if (hasCaps) {
        const topY = baseY + 72 * sy;
        d.position.set(x, topY - 13.5 * sy * sc, z);
        d.rotation.set(0, i * 0.7, 0);
        d.scale.set(sc * 1.35, sc, sc);
        d.updateMatrix();
        this.mountainCaps.setMatrixAt(i, d.matrix);
      }
    }
    this.mountains.count = this.maxMountains;
    this.mountainCaps.count = hasCaps ? this.maxMountains : 0;
    this.mountains.instanceMatrix.needsUpdate = true;
    this.mountainCaps.instanceMatrix.needsUpdate = true;

    // ---------------- Weather ----------------
    if (this.rainMesh.visible) {
      const isSnow = weather === 'snow';
      const fallSpeed = isSnow ? 3.2 : 25;
      const drift = isSnow ? 1.8 : 0.7;
      for (let i = 0; i < this.weatherCount; i++) {
        let wx = this.weatherOffsets[i * 3];
        let wy = this.weatherOffsets[i * 3 + 1] - fallSpeed * dt;
        let wz = this.weatherOffsets[i * 3 + 2] + Math.max(8, speedMs * 0.85) * dt;
        if (isSnow) wx += Math.sin(wy * 0.9 + i * 0.7) * drift * dt;
        if (wy < 0) {
          wy = 12.5 + Math.random() * 2;
          wx = (Math.random() - 0.5) * 28;
        }
        if (wz > 2) {
          wz = -52 - Math.random() * 14;
          wx = (Math.random() - 0.5) * 28;
        }
        this.weatherOffsets[i * 3] = wx;
        this.weatherOffsets[i * 3 + 1] = wy;
        this.weatherOffsets[i * 3 + 2] = wz;

        d.position.set(wx, wy, wz);
        if (isSnow) {
          d.rotation.set(0, 0, 0);
          d.scale.set(3.1, 0.2, 1);
        } else {
          d.rotation.set(0.24, 0, 0);
          d.scale.set(1, 1.12 + Math.min(0.4, speedMs * 0.008), 1);
        }
        d.updateMatrix();
        this.rainMesh.setMatrixAt(i, d.matrix);
      }
      this.rainMesh.count = this.weatherCount;
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // ---------------- Scrape sparks ----------------
    let anySpark = false;
    for (let i = 0; i < this.maxSparks; i++) {
      if (this.sparkLife[i] > 0) {
        anySpark = true;
        this.sparkLife[i] -= dt;
        this.sparkPos[i * 3] += this.sparkVel[i * 3] * dt;
        this.sparkPos[i * 3 + 1] += this.sparkVel[i * 3 + 1] * dt;
        this.sparkPos[i * 3 + 2] += this.sparkVel[i * 3 + 2] * dt;
        this.sparkVel[i * 3 + 1] -= 14 * dt;
        d.position.set(this.sparkPos[i * 3], Math.max(0.05, this.sparkPos[i * 3 + 1]), this.sparkPos[i * 3 + 2]);
        d.rotation.set(0, 0, 0);
        const s = Math.max(0.01, this.sparkLife[i] * 2.5);
        d.scale.set(s, s, s * 1.8);
      } else {
        d.position.set(0, -50, 0);
        d.scale.set(0.001, 0.001, 0.001);
      }
      d.updateMatrix();
      this.sparksMesh.setMatrixAt(i, d.matrix);
    }
    this.sparksMesh.count = anySpark ? this.maxSparks : 0;
    this.sparksMesh.visible = anySpark;
    this.sparksMesh.instanceMatrix.needsUpdate = true;
  }
}
