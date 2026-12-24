import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BlasterCannon } from './cannons';
import { BIKE_CANNON_MOUNT } from './camera';
import { SkinnedRiderRig, type RiderAnimState } from './skinned-rider';

/**
 * Procedural clean-room 3D models for the player motorcycle and human rider.
 * All parts are authored from primitives and merged by material so a complete
 * detailed bike + rigged rider costs only a small number of draw calls.
 */

type MatKey = 'std' | 'metal' | 'matte' | 'glass' | 'emissive';

export const RIG_MATS: Record<MatKey, THREE.Material> = {
  std: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.5, envMapIntensity: 1.2 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.9, envMapIntensity: 1.35 }),
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.5 }),
  glass: new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.06, metalness: 0.75, transparent: true, opacity: 0.52,
    side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.5
  }),
  emissive: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
};

// Single shared material for the merged wheels (tyre + rim + discs in one draw call)
const WHEEL_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.42, envMapIntensity: 1.0 });

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

class GeoBucket {
  private buckets: Record<MatKey, THREE.BufferGeometry[]> = {
    std: [], metal: [], matte: [], glass: [], emissive: []
  };

  public add(
    key: MatKey,
    geo: THREE.BufferGeometry,
    colorHex: string,
    x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0,
    sx = 1, sy = 1, sz = 1
  ): void {
    const e = new THREE.Euler(rx, ry, rz);
    _q.setFromEuler(e);
    this.addWithMatrix(key, geo, colorHex, new THREE.Vector3(x, y, z), _q.clone(), new THREE.Vector3(sx, sy, sz));
  }

  public addQuat(
    key: MatKey,
    geo: THREE.BufferGeometry,
    colorHex: string,
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    scale: THREE.Vector3 = new THREE.Vector3(1, 1, 1)
  ): void {
    this.addWithMatrix(key, geo, colorHex, pos, quat.clone(), scale);
  }

  public addLimb(
    key: MatKey,
    a: [number, number, number],
    b: [number, number, number],
    radius: number,
    colorHex: string,
    radial = 8
  ): void {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const mid = va.clone().add(vb).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(_up, dir.clone().normalize());
    const geo = new THREE.CapsuleGeometry(radius, Math.max(0.005, len - radius * 2), 4, radial);
    this.addQuat(key, geo, colorHex, mid, quat);
  }

  private addWithMatrix(
    key: MatKey,
    geo: THREE.BufferGeometry,
    colorHex: string,
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    scale: THREE.Vector3
  ): void {
    let g = geo.clone();
    if (g.index) g = g.toNonIndexed();
    _m.compose(pos, quat, scale);
    g.applyMatrix4(_m);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Metal parts share the glossy 'std' material bucket to save one draw call per group
    const target: MatKey = key === 'metal' ? 'std' : key;
    this.buckets[target].push(g);
  }

  /** Merges every bucket into a single vertex-coloured mesh (used for wheels). */
  public buildMerged(material: THREE.Material): THREE.Mesh {
    const all: THREE.BufferGeometry[] = [];
    for (const key of Object.keys(this.buckets) as MatKey[]) {
      all.push(...this.buckets[key]);
      this.buckets[key] = [];
    }
    const merged = mergeGeometries(all, false);
    for (const g of all) g.dispose();
    if (merged) merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged ?? new THREE.BufferGeometry(), material);
    mesh.frustumCulled = false;
    return mesh;
  }

  public build(): THREE.Group {
    const group = new THREE.Group();
    for (const key of Object.keys(this.buckets) as MatKey[]) {
      const geos = this.buckets[key];
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      this.buckets[key] = [];
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, RIG_MATS[key]);
      mesh.frustumCulled = false;
      if (key === 'glass') mesh.renderOrder = 2;
      group.add(mesh);
    }
    return group;
  }
}

export interface WheelModel {
  group: THREE.Mesh;
}

export function buildWheel(): WheelModel {
  const b = new GeoBucket();
  // Tire (axis along X after rotating torus)
  b.add('matte', new THREE.TorusGeometry(0.255, 0.085, 8, 22), '#0e1116', 0, 0, 0, 0, Math.PI / 2, 0);
  // Sidewall subtle ring
  b.add('matte', new THREE.TorusGeometry(0.24, 0.012, 4, 16), '#1c222b', 0, 0, 0, 0, Math.PI / 2, 0);
  // Rim barrel
  b.add('metal', new THREE.CylinderGeometry(0.172, 0.172, 0.10, 14), '#c8d2de', 0, 0, 0, 0, 0, Math.PI / 2);
  b.add('matte', new THREE.CylinderGeometry(0.14, 0.14, 0.11, 8), '#131920', 0, 0, 0, 0, 0, Math.PI / 2);
  // 5 spokes
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.add('metal', new THREE.BoxGeometry(0.11, 0.035, 0.29), '#aeb9c7', 0, 0, 0, a, 0, 0);
  }
  // Hub + axle
  b.add('metal', new THREE.CylinderGeometry(0.055, 0.055, 0.14, 8), '#9aa6b5', 0, 0, 0, 0, 0, Math.PI / 2);
  // Brake discs both sides + caliper
  for (const sx of [-0.062, 0.062]) {
    b.add('metal', new THREE.CylinderGeometry(0.135, 0.135, 0.012, 14), '#8b97a7', sx, 0, 0, 0, 0, Math.PI / 2);
  }
  b.add('matte', new THREE.BoxGeometry(0.055, 0.075, 0.09), '#c2410c', 0.075, 0.115, 0.015, 0, 0, 0);
  return { group: b.buildMerged(WHEEL_MAT) };
}

export interface MotorcycleModel {
  root: THREE.Group;
  steerGroup: THREE.Group;
  frontWheel: THREE.Mesh;
  rearWheel: THREE.Mesh;
  tailMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshBasicMaterial;
  brakeDiscGlow: THREE.MeshBasicMaterial;
  cannons: { left: BlasterCannon; right: BlasterCannon };
}

export function buildMotorcycle(paintHex: string): MotorcycleModel {
  const root = new THREE.Group();

  // ---------- Chassis / bodywork (static relative to root) ----------
  const b = new GeoBucket();
  const darkFrame = '#1c232e';
  const engineDark = '#2b3340';
  const metal = '#b9c4d2';
  const seatMat = '#161b23';

  // Engine block + cylinder fins
  b.add('std', new RoundedBoxGeometry(0.36, 0.40, 0.54, 2, 0.06), engineDark, 0, 0.56, 0.08);
  b.add('std', new RoundedBoxGeometry(0.30, 0.16, 0.42, 2, 0.04), '#394454', 0, 0.79, 0.02, 0.18, 0, 0);
  for (let i = 0; i < 4; i++) {
    b.add('metal', new THREE.BoxGeometry(0.38, 0.018, 0.34), '#7c8798', 0, 0.62 + i * 0.052, 0.03);
  }
  // Frame spars + trellis tubes
  for (const sx of [-1, 1]) {
    b.add('metal', new RoundedBoxGeometry(0.055, 0.10, 0.86, 2, 0.02), darkFrame, sx * 0.205, 0.74, -0.02, 0, 0, 0);
    b.addLimb('metal', [sx * 0.21, 0.96, -0.42], [sx * 0.21, 0.62, 0.16], 0.022, metal, 6);
    b.addLimb('metal', [sx * 0.21, 0.62, 0.16], [sx * 0.20, 0.80, 0.60], 0.022, metal, 6);
  }
  // Swingarm + chain + rear shock
  for (const sx of [-1, 1]) {
    b.add('metal', new RoundedBoxGeometry(0.06, 0.11, 0.68, 2, 0.02), '#4c5665', sx * 0.155, 0.43, 0.50, -0.10, 0, 0);
  }
  b.add('matte', new THREE.BoxGeometry(0.03, 0.11, 0.60), '#0c0f14', 0.135, 0.42, 0.50, -0.10, 0, 0);
  b.add('metal', new THREE.CylinderGeometry(0.045, 0.05, 0.30, 10), '#94a3b8', 0, 0.60, 0.34, 0.22, 0, 0);
  // Footpegs
  for (const sx of [-1, 1]) {
    b.add('metal', new THREE.CylinderGeometry(0.018, 0.018, 0.15, 8), '#7c8798', sx * 0.29, 0.45, 0.25, 0, 0, Math.PI / 2);
  }
  // Exhaust header + muffler + tip
  b.addLimb('metal', [0.12, 0.42, -0.18], [0.20, 0.34, 0.22], 0.032, '#9aa6b5', 8);
  b.add('metal', new THREE.CylinderGeometry(0.055, 0.048, 0.46, 12), '#adb8c6', 0.235, 0.43, 0.68, Math.PI / 2 - 0.20, 0, 0);
  b.add('metal', new THREE.CylinderGeometry(0.048, 0.055, 0.10, 12), '#404955', 0.265, 0.385, 0.92, Math.PI / 2 - 0.20, 0, 0);
  // Fuel tank
  b.add('std', new THREE.SphereGeometry(1, 18, 12), paintHex, 0, 0.885, -0.10, 0, 0, 0, 0.245, 0.175, 0.42);
  b.add('std', new RoundedBoxGeometry(0.30, 0.08, 0.46, 2, 0.04), paintHex, 0, 0.985, -0.14, -0.06, 0, 0);
  // Tank cap
  b.add('metal', new THREE.CylinderGeometry(0.055, 0.055, 0.025, 12), '#cbd5e1', 0, 1.06, -0.22);
  // Front side fairings (sculpted panels)
  for (const sx of [-1, 1]) {
    b.add('std', new RoundedBoxGeometry(0.075, 0.40, 0.66, 2, 0.035), paintHex, sx * 0.225, 0.70, -0.27, 0.12, sx * 0.06, sx * 0.10);
    // Air vent gills
    b.add('matte', new THREE.BoxGeometry(0.02, 0.045, 0.28), '#0d1117', sx * 0.268, 0.66, -0.28, 0.12, 0, 0);
    // Accent stripe
    b.add('std', new RoundedBoxGeometry(0.03, 0.06, 0.50, 2, 0.015), '#f1f5f9', sx * 0.262, 0.83, -0.30, 0.12, 0, 0);
  }
  // Nose fairing + belly pan
  b.add('std', new THREE.SphereGeometry(1, 16, 12), paintHex, 0, 0.88, -0.62, 0.22, 0, 0, 0.245, 0.185, 0.30);
  b.add('std', new RoundedBoxGeometry(0.38, 0.17, 0.46, 2, 0.05), paintHex, 0, 0.44, -0.20, 0.06, 0, 0);
  b.add('matte', new RoundedBoxGeometry(0.15, 0.07, 0.07, 2, 0.02), '#0a0e13', 0, 0.79, -0.885);
  // Windscreen (separate glass)
  b.add('glass', new THREE.PlaneGeometry(0.36, 0.26), '#9fd4ff', 0, 1.115, -0.63, -1.02, 0, 0, 1, 1, 1);
  // Seat + tail cowl
  b.add('matte', new RoundedBoxGeometry(0.27, 0.085, 0.54, 2, 0.035), seatMat, 0, 0.845, 0.35, -0.06, 0, 0);
  b.add('std', new RoundedBoxGeometry(0.27, 0.16, 0.52, 2, 0.05), paintHex, 0, 0.885, 0.64, -0.16, 0, 0);
  b.add('std', new RoundedBoxGeometry(0.20, 0.10, 0.24, 2, 0.04), paintHex, 0, 0.955, 0.88, -0.35, 0, 0);
  // Rear fender, plate, rear hugger
  b.add('matte', new RoundedBoxGeometry(0.18, 0.055, 0.34, 2, 0.02), '#161b23', 0, 0.61, 0.82, 0.42, 0, 0);
  b.add('std', new THREE.BoxGeometry(0.17, 0.10, 0.02), '#d7dee8', 0, 0.59, 0.985, -0.24, 0, 0);
  b.add('matte', new RoundedBoxGeometry(0.17, 0.07, 0.42, 2, 0.03), '#141920', 0, 0.585, 0.72, 0.25, 0, 0);
  // Rear indicators
  for (const sx of [-1, 1]) {
    b.add('emissive', new THREE.BoxGeometry(0.05, 0.035, 0.05), '#fbbf24', sx * 0.17, 0.78, 0.95);
  }
  const staticGroup = b.build();
  root.add(staticGroup);

  // Headlight lens (separate for night intensity control)
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff6d8', toneMapped: false });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), headMat);
  headMesh.scale.set(0.145, 0.065, 0.05);
  headMesh.position.set(0, 0.875, -0.905);
  root.add(headMesh);

  // Tail light (separate for brake intensity)
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#5a0a12', emissive: '#ff2035', emissiveIntensity: 1.3, roughness: 0.25, metalness: 0.1
  });
  const tailMesh = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.045, 0.045, 2, 0.015), tailMat);
  tailMesh.position.set(0, 0.875, 0.985);
  root.add(tailMesh);
  const brakeDiscGlow = new THREE.MeshBasicMaterial({ color: '#ff4d2e', toneMapped: false });
  brakeDiscGlow.color.set('#000000');

  // ---------- Steering assembly (forks + bars + mirrors + fender) ----------
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 0.98, -0.55);
  const sb = new GeoBucket();
  // Fork tubes: bottom at wheel axle (relative y -0.65, z -0.23)
  for (const sx of [-1, 1]) {
    sb.add('metal', new THREE.CylinderGeometry(0.026, 0.030, 0.78, 10), '#cfd8e3', sx * 0.135, -0.325, -0.115, 0.34, 0, 0);
    sb.add('std', new THREE.CylinderGeometry(0.038, 0.042, 0.30, 10), '#1f2732', sx * 0.135, -0.13, -0.04, 0.34, 0, 0);
  }
  // Triple clamps
  sb.add('metal', new RoundedBoxGeometry(0.44, 0.045, 0.14, 2, 0.02), '#6b7686', 0, 0.02, 0.0);
  sb.add('metal', new RoundedBoxGeometry(0.42, 0.04, 0.13, 2, 0.02), '#6b7686', 0, -0.14, -0.06, 0.34, 0, 0);
  // Clip-on handlebars + grips
  sb.add('metal', new THREE.CylinderGeometry(0.017, 0.017, 0.62, 8), '#aab5c3', 0, 0.115, 0.065, 0, 0, Math.PI / 2);
  for (const sx of [-1, 1]) {
    sb.add('matte', new THREE.CylinderGeometry(0.028, 0.028, 0.12, 10), '#11151b', sx * 0.29, 0.112, 0.065, 0, 0, Math.PI / 2);
    sb.add('metal', new THREE.CylinderGeometry(0.02, 0.02, 0.025, 8), '#d4dde8', sx * 0.36, 0.112, 0.065, 0, 0, Math.PI / 2);
    // Mirror stalk + housing + reflective glass
    sb.addLimb('metal', [sx * 0.24, 0.14, 0.05], [sx * 0.36, 0.255, 0.03], 0.012, '#7b8798', 6);
    sb.add('std', new RoundedBoxGeometry(0.15, 0.085, 0.045, 2, 0.02), paintHex, sx * 0.385, 0.275, 0.025, 0, 0, sx * -0.12);
    sb.add('glass', new THREE.PlaneGeometry(0.115, 0.055), '#9dc8ff', sx * 0.385, 0.275, 0.005, 0, 0, 0, 1, 1, 1);
  }
  // Front fender hugging wheel
  sb.add('std', new RoundedBoxGeometry(0.18, 0.055, 0.43, 2, 0.025), paintHex, 0, -0.35, -0.22, 0.16, 0, 0);
  sb.add('std', new RoundedBoxGeometry(0.18, 0.045, 0.24, 2, 0.02), paintHex, 0, -0.45, -0.37, 0.62, 0, 0);
  // Front indicators
  for (const sx of [-1, 1]) {
    sb.add('emissive', new THREE.BoxGeometry(0.055, 0.035, 0.04), '#fbbf24', sx * 0.20, -0.03, -0.055);
  }
  steerGroup.add(sb.build());
  root.add(steerGroup);

  // ---------- Wheels ----------
  // Front wheel lives inside the steering assembly so it turns with the forks.
  const frontWheel = buildWheel().group;
  frontWheel.position.set(0, -0.64, -0.23);
  steerGroup.add(frontWheel);
  const rearWheel = buildWheel().group;
  rearWheel.position.set(0, 0.34, 0.82);
  root.add(rearWheel);

  // ---------- Twin nose-mounted blaster cannons ----------
  // Visible on the bike front in chase/cinematic/showroom views and fired via
  // PlayerRig.fireBlaster(); muzzle position mirrors camera.ts constants.
  const leftCannon = new BlasterCannon(paintHex);
  const rightCannon = new BlasterCannon(paintHex);
  leftCannon.root.position.set(-BIKE_CANNON_MOUNT.x, BIKE_CANNON_MOUNT.y, -BIKE_CANNON_MOUNT.forward);
  rightCannon.root.position.set(BIKE_CANNON_MOUNT.x, BIKE_CANNON_MOUNT.y, -BIKE_CANNON_MOUNT.forward);
  root.add(leftCannon.root, rightCannon.root);

  return { root, steerGroup, frontWheel, rearWheel, tailMat, headMat, brakeDiscGlow, cannons: { left: leftCannon, right: rightCannon } };
}

export interface RiderModel {
  root: THREE.Group;
  upper: THREE.Group;
}

export type RiderPose = 'riding' | 'standing';

export function buildRider(opts: {
  paintHex: string;
  gloveHex: string;
  pose?: RiderPose;
}): RiderModel {
  const pose = opts.pose ?? 'riding';
  const root = new THREE.Group();
  const upper = new THREE.Group();
  const jacket = '#232b37';
  const jacketPanel = '#303b4b';
  const accent = opts.paintHex;
  const pants = '#19212b';
  const boot = '#0e1218';
  const glove = opts.gloveHex;
  const skin = '#c58c68';
  const armor = '#3a4657';
  const stripe = '#dbe4ef';

  const standing = pose === 'standing';
  const hipY = standing ? 0.95 : 0.955;
  const hipZ = standing ? 0.0 : 0.34;
  const chestY = standing ? 1.33 : 1.235;
  const chestZ = standing ? 0.0 : 0.185;
  const shoulderY = standing ? 1.41 : 1.315;
  const shoulderZ = standing ? 0.0 : 0.155;
  const headY = standing ? 1.665 : 1.565;
  const headZ = standing ? 0.005 : 0.015;
  const torsoPitch = standing ? 0 : -0.52;
  const pivot = new THREE.Vector3(0, hipY, hipZ);

  // ---------- Lower body (static relative to root) ----------
  const lb = new GeoBucket();
  // Pelvis / waist
  lb.add('matte', new RoundedBoxGeometry(0.31, 0.20, 0.25, 2, 0.07), pants, 0, hipY, hipZ, standing ? 0 : -0.15, 0, 0);
  // Belt
  lb.add('matte', new RoundedBoxGeometry(0.32, 0.045, 0.26, 2, 0.02), '#0c0f14', 0, hipY + 0.045, hipZ - 0.005, standing ? 0 : -0.15, 0, 0);

  for (const sx of [-1, 1]) {
    if (standing) {
      const hip: [number, number, number] = [sx * 0.115, 0.94, 0.0];
      const knee: [number, number, number] = [sx * 0.135, 0.53, 0.025];
      const ankle: [number, number, number] = [sx * 0.14, 0.13, 0.0];
      lb.addLimb('matte', hip, knee, 0.088, pants, 10);
      lb.addLimb('matte', knee, ankle, 0.070, pants, 10);
      // Knee armor
      lb.add('matte', new THREE.SphereGeometry(0.075, 10, 8), armor, sx * 0.14, 0.53, 0.055, 0, 0, 0, 1, 1.1, 0.75);
      // Boots
      lb.add('matte', new RoundedBoxGeometry(0.125, 0.17, 0.17, 2, 0.04), boot, sx * 0.14, 0.13, 0.0);
      lb.add('matte', new RoundedBoxGeometry(0.115, 0.075, 0.28, 2, 0.03), boot, sx * 0.14, 0.045, -0.065);
      lb.add('metal', new RoundedBoxGeometry(0.13, 0.03, 0.06, 2, 0.01), '#8d99a9', sx * 0.14, 0.10, 0.085);
    } else {
      // Seated sport-riding pose: hip -> knee (tank hug) -> boot on pegs
      const hip: [number, number, number] = [sx * 0.145, 0.925, 0.33];
      const knee: [number, number, number] = [sx * 0.295, 0.725, -0.025];
      const ankle: [number, number, number] = [sx * 0.275, 0.475, 0.195];
      lb.addLimb('matte', hip, knee, 0.092, pants, 10);
      lb.addLimb('matte', knee, ankle, 0.072, pants, 10);
      // Knee slider + armor
      lb.add('matte', new THREE.SphereGeometry(0.088, 10, 8), armor, sx * 0.30, 0.725, -0.045, 0, 0, 0, 1, 1.15, 0.8);
      lb.add('matte', new RoundedBoxGeometry(0.07, 0.085, 0.09, 2, 0.025), accent, sx * 0.335, 0.72, -0.09, 0, 0, sx * 0.1);
      // Boots on rearsets
      lb.add('matte', new RoundedBoxGeometry(0.115, 0.15, 0.16, 2, 0.035), boot, sx * 0.285, 0.455, 0.20);
      lb.add('matte', new RoundedBoxGeometry(0.105, 0.075, 0.29, 2, 0.03), boot, sx * 0.285, 0.425, 0.10, 0.12, 0, 0);
      lb.add('metal', new RoundedBoxGeometry(0.12, 0.028, 0.055, 2, 0.01), '#8894a4', sx * 0.285, 0.475, 0.27);
    }
  }
  const legs = lb.build();
  legs.position.sub(pivot);
  const legsHolder = new THREE.Group();
  legsHolder.position.copy(pivot);
  legsHolder.add(legs);
  root.add(legsHolder);

  // ---------- Upper body (torso, arms, helmet) ----------
  const ub = new GeoBucket();

  // Torso: stacked armor/torso volumes from pelvis to chest
  const torsoGeo = new THREE.CapsuleGeometry(0.155, 0.40, 5, 12);
  ub.add('matte', torsoGeo, jacket, 0, chestY, chestZ, torsoPitch, 0, 0, 1.20, 1.0, 0.82);
  // Jacket chest protectors
  ub.add('std', new RoundedBoxGeometry(0.30, 0.26, 0.10, 2, 0.045), jacketPanel, 0, chestY + 0.09, chestZ - 0.075, torsoPitch, 0, 0);
  // Abdominal panels
  ub.add('matte', new RoundedBoxGeometry(0.27, 0.19, 0.12, 2, 0.045), jacketPanel, 0, chestY - 0.12, chestZ + 0.04, torsoPitch, 0, 0);
  // Reflective accent stripes
  ub.add('std', new RoundedBoxGeometry(0.255, 0.035, 0.03, 2, 0.012), stripe, 0, chestY + 0.12, chestZ - 0.132, torsoPitch, 0, 0);
  for (const sx of [-1, 1]) {
    ub.add('std', new RoundedBoxGeometry(0.05, 0.28, 0.045, 2, 0.015), accent, sx * 0.145, chestY + 0.03, chestZ - 0.092, torsoPitch, 0, sx * 0.1);
  }
  // Zipper
  ub.add('metal', new THREE.BoxGeometry(0.014, 0.40, 0.02), '#9ca8b8', 0, chestY, chestZ - 0.128, torsoPitch, 0, 0);
  // Back aero hump
  ub.add('matte', new THREE.SphereGeometry(1, 12, 9), jacketPanel, 0, chestY + 0.19, chestZ + 0.15, torsoPitch, 0, 0, 0.135, 0.16, 0.12);
  // Neck
  ub.add('matte', new THREE.CylinderGeometry(0.06, 0.075, 0.10, 10), skin, 0, shoulderY + 0.045, shoulderZ - 0.005, standing ? 0 : -0.3, 0, 0);

  // Shoulders + arms to grips / relaxed at sides
  for (const sx of [-1, 1]) {
    // Shoulder cap
    ub.add('matte', new THREE.SphereGeometry(0.095, 12, 9), jacket, sx * 0.205, shoulderY, shoulderZ, 0, 0, 0, 1.05, 0.92, 1.02);
    ub.add('std', new RoundedBoxGeometry(0.13, 0.045, 0.15, 2, 0.02), accent, sx * 0.235, shoulderY + 0.03, shoulderZ, 0, 0, sx * 0.55);

    let shoulder: [number, number, number];
    let elbow: [number, number, number];
    let hand: [number, number, number];
    if (standing) {
      shoulder = [sx * 0.20, shoulderY - 0.02, 0.0];
      elbow = [sx * 0.265, 1.14, 0.015];
      hand = [sx * 0.245, 0.875, 0.03];
    } else {
      shoulder = [sx * 0.205, shoulderY - 0.015, shoulderZ];
      elbow = [sx * 0.355, 1.115, 0.025];
      hand = [sx * 0.30, 1.095, -0.48];
    }
    ub.addLimb('matte', shoulder, elbow, 0.082, jacket, 10);
    ub.addLimb('matte', elbow, hand, 0.068, jacket, 10);
    // Elbow armor
    ub.add('matte', new THREE.SphereGeometry(0.072, 10, 8), armor, elbow[0], elbow[1], elbow[2]);
    // Forearm accent stripe
    ub.addLimb('std', [
      elbow[0] + (hand[0] - elbow[0]) * 0.42,
      elbow[1] + (hand[1] - elbow[1]) * 0.42,
      elbow[2] + (hand[2] - elbow[2]) * 0.42
    ], [
      elbow[0] + (hand[0] - elbow[0]) * 0.52,
      elbow[1] + (hand[1] - elbow[1]) * 0.52,
      elbow[2] + (hand[2] - elbow[2]) * 0.52
    ], 0.071, accent, 10);
    // Gloves with knuckle guard
    ub.add('matte', new RoundedBoxGeometry(0.105, 0.085, 0.125, 2, 0.03), glove, hand[0], hand[1], hand[2], standing ? 0 : 0.25, 0, 0);
    ub.add('std', new RoundedBoxGeometry(0.085, 0.028, 0.075, 2, 0.012), armor, hand[0], hand[1] + 0.042, hand[2] - 0.015, standing ? 0 : 0.25, 0, 0);
  }

  // Helmet: shell, chin bar, visor, rear spoiler, accent stripe, vents
  const helmetCenter = new THREE.Vector3(0, headY, headZ);
  ub.add('std', new THREE.SphereGeometry(0.155, 18, 14), accent, helmetCenter.x, helmetCenter.y, helmetCenter.z, -0.10, 0, 0, 1.0, 1.04, 1.13);
  // Chin guard
  ub.add('std', new RoundedBoxGeometry(0.245, 0.105, 0.15, 2, 0.05), accent, 0, headY - 0.085, headZ - 0.105, 0.18, 0, 0);
  ub.add('matte', new RoundedBoxGeometry(0.12, 0.045, 0.045, 2, 0.015), '#0c1016', 0, headY - 0.105, headZ - 0.185, 0.18, 0, 0);
  // Visor: dark glossy bubble across the front
  ub.add('glass', new THREE.SphereGeometry(0.152, 18, 12), '#0e1a2a', 0, headY + 0.012, headZ - 0.022, -0.10, 0, 0, 0.93, 0.56, 0.96);
  // Visor tint strip + top brow
  ub.add('matte', new RoundedBoxGeometry(0.26, 0.035, 0.05, 2, 0.015), '#101720', 0, headY + 0.10, headZ - 0.115, -0.2, 0, 0);
  // Centre racing stripe over crown
  ub.add('std', new THREE.TorusGeometry(0.153, 0.018, 6, 18, Math.PI), stripe, 0, headY + 0.005, headZ + 0.012, 0, 0, 0, 1.0, 1.05, 1.12);
  // Rear spoiler
  ub.add('std', new RoundedBoxGeometry(0.21, 0.045, 0.11, 2, 0.015), accent, 0, headY + 0.035, headZ + 0.175, -0.45, 0, 0);
  // Chin vent + side vents
  ub.add('matte', new THREE.BoxGeometry(0.10, 0.018, 0.03), '#0a0d12', 0, headY - 0.035, headZ - 0.185, 0.25, 0, 0);

  const upperMeshes = ub.build();
  upperMeshes.position.sub(pivot);
  upper.position.copy(pivot);
  upper.add(upperMeshes);
  root.add(upper);

  return { root, upper };
}

export interface PlayerRigOptions {
  paintHex: string;
  gloveHex: string;
}

/**
 * Combined third-person player rig with procedural animation:
 * steering, suspension bob, lean, wheel spin, wheelie, tuck/brake rider motion,
 * brake light and headlight response.
 */
export class PlayerRig {
  public readonly root = new THREE.Group();
  public readonly bike: MotorcycleModel;
  public rider: RiderModel;
  public skinnedRider: SkinnedRiderRig;
  private lastPaint = '';
  private lastGlove = '';
  private wheelieGroup = new THREE.Group();
  private leanGroup = new THREE.Group();
  private riderOffsetGroup = new THREE.Group();
  private wheelSpin = 0;
  private time = 0;
  private crashRoll = 0;
  private animState: RiderAnimState = 'ride';
  private animStateT = 0;

  constructor(opts: PlayerRigOptions) {
    this.root.add(this.leanGroup);
    this.leanGroup.add(this.wheelieGroup);
    this.bike = buildMotorcycle(opts.paintHex);
    // Pivot wheelies around the rear tyre contact patch (z = +0.82) so the front lifts
    this.bike.root.position.z = -0.82;
    this.wheelieGroup.add(this.bike.root);
    // Procedural rider shown immediately on frame 0 as fallback while rider.glb loads.
    this.rider = buildRider({ paintHex: opts.paintHex, gloveHex: opts.gloveHex, pose: 'riding' });
    this.bike.root.add(this.rider.root);
    // Dismountable external Mixamo skinned 3D rider lives under root (world-aligned to bike patch).
    this.root.add(this.riderOffsetGroup);
    this.skinnedRider = new SkinnedRiderRig({
      paintHex: opts.paintHex,
      gloveHex: opts.gloveHex,
      onReady: () => {
        this.rider.root.visible = false;
        this.skinnedRider.root.visible = true;
      }
    });
    this.riderOffsetGroup.add(this.skinnedRider.root);
    this.lastPaint = opts.paintHex;
    this.lastGlove = opts.gloveHex;
    this.root.visible = false;
  }

  public setColors(paintHex: string, gloveHex: string): void {
    if (paintHex === this.lastPaint && gloveHex === this.lastGlove) return;
    this.lastPaint = paintHex;
    this.lastGlove = gloveHex;
    // Rebuild rig materials cleanly when customization changes
    this.disposeGroup(this.bike.root);
    this.wheelieGroup.remove(this.bike.root);
    const nb = buildMotorcycle(paintHex);
    nb.root.position.z = -0.82;
    this.bike.root = nb.root;
    this.bike.steerGroup = nb.steerGroup;
    this.bike.frontWheel = nb.frontWheel;
    this.bike.rearWheel = nb.rearWheel;
    this.bike.tailMat = nb.tailMat;
    this.bike.headMat = nb.headMat;
    this.bike.cannons = nb.cannons;
    this.wheelieGroup.add(nb.root);
    this.rider = buildRider({ paintHex, gloveHex, pose: 'riding' });
    this.rider.root.visible = !this.skinnedRider.isLoaded();
    nb.root.add(this.rider.root);
    this.skinnedRider.setColors(paintHex, gloveHex);
  }

  public setAnimState(state: RiderAnimState, stateT = 0): void {
    this.animState = state;
    this.animStateT = stateT;
  }

  /** Offset the rider off the bike during the Checkpoint dismount/dance sequence. */
  public setDismountTransform(offsetX: number, offsetZ: number, yawRad: number): void {
    this.riderOffsetGroup.position.set(offsetX, 0, offsetZ);
    this.riderOffsetGroup.rotation.y = yawRad;
  }

  private disposeGroup(g: THREE.Object3D): void {
    g.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
      }
    });
  }

  public setHeadlight(on: boolean, highBeam: boolean): void {
    this.bike.headMat.color.set(on ? (highBeam ? '#ffffff' : '#fff4d0') : '#7c8490');
  }

  /** Fire the left (-1) or right (+1) handlebar/nose cannon (recoil, flash, aim). */
  public fireBlaster(side: -1 | 1, aimYaw = 0): void {
    (side < 0 ? this.bike.cannons.left : this.bike.cannons.right).fire(aimYaw);
  }

  /** Animate cannon recoil/aim/coil glow. `energyNorm` is 0..1 blaster charge. */
  public updateWeapons(dt: number, energyNorm = 1, timeSec = 0): void {
    this.bike.cannons.left.update(dt, energyNorm, timeSec);
    this.bike.cannons.right.update(dt, energyNorm, timeSec);
  }

  public resetWeapons(): void {
    this.bike.cannons.left.reset();
    this.bike.cannons.right.reset();
  }

  /** Fire the machine gun pod with rapid-fire bursts. */
  public fireMachineGun(): void {
    this.bike.cannons.left.fireMachineGun();
    this.bike.cannons.right.fireMachineGun();
  }

  public update(dt: number, state: {
    speedKmh: number;
    steer: number;
    throttle: number;
    brake: number;
    leanRad: number;
    wheeliePitch: number;
    wheelieActive: boolean;
    crashed: boolean;
  }): void {
    this.time += dt;
    const speedMs = state.speedKmh / 3.6;
    this.wheelSpin -= (speedMs / 0.34) * dt;
    this.bike.frontWheel.rotation.x = this.wheelSpin;
    this.bike.rearWheel.rotation.x = this.wheelSpin;

    // Steering geometry + subtle counter-steer visual
    const steerAngle = -state.steer * 0.30 * (1 - Math.min(0.65, state.speedKmh / 320));
    this.bike.steerGroup.rotation.y = steerAngle;
    this.leanGroup.rotation.z = state.leanRad;
    this.leanGroup.rotation.y = state.steer * 0.045;
    // Slightly exaggerated visual pitch (rear-contact pivot adds the rest)
    this.wheelieGroup.rotation.x = state.wheeliePitch * 1.28;
    // Suspension bob & high-speed micro-vibration
    const bob = Math.sin(this.time * 9.5) * 0.006 * Math.min(1, speedMs / 40) + (state.brake > 0.1 ? 0.012 * state.brake : 0);
    this.wheelieGroup.position.set(0, bob - state.leanRad * 0.08, 0.82);

    // Rider animation: tuck under throttle / high speed, sit up under braking
    const tuck = Math.max(state.throttle * 0.45, Math.min(1, state.speedKmh / 180) * 0.35) - state.brake * 0.32;
    const breathe = Math.sin(this.time * 2.2) * 0.008;
    this.rider.upper.rotation.x = -tuck * 0.30 + state.brake * 0.08 + breathe - state.wheeliePitch * 0.55;
    this.rider.upper.rotation.z = -state.leanRad * 0.35 + Math.sin(this.time * 1.3) * 0.006;
    this.rider.upper.rotation.y = state.steer * 0.04;

    // Drive external Mixamo skinned 3D rider (keeps procedural rider hidden once ready)
    if (this.skinnedRider.isLoaded()) {
      const dismounted =
        this.animState === 'dismount' ||
        this.animState === 'walk_to_power' ||
        this.animState === 'grab_power' ||
        this.animState === 'happy_dance' ||
        this.animState === 'remount';
      if (!dismounted) {
        this.riderOffsetGroup.position.set(0, -state.leanRad * 0.08, 0);
        this.riderOffsetGroup.rotation.set(state.wheeliePitch * 0.9, state.steer * 0.045, state.leanRad);
      } else {
        this.riderOffsetGroup.rotation.x = 0;
        this.riderOffsetGroup.rotation.z = 0;
      }
      this.skinnedRider.update({
        dt,
        state: state.crashed ? 'crash' : this.animState,
        stateT: this.animStateT,
        speedKmh: state.speedKmh,
        steer: state.steer,
        throttle: state.throttle,
        brake: state.brake,
        leanRad: state.leanRad,
        wheeliePitch: state.wheeliePitch
      });
    }

    // Brake light glow
    this.bike.tailMat.emissiveIntensity = state.brake > 0.1 ? 3.2 : 1.25;

    // Crash reaction (only visible briefly before results modal takes over)
    if (state.crashed) {
      this.crashRoll = Math.min(1.15, this.crashRoll + dt * 3.8);
      this.leanGroup.rotation.z = state.leanRad + this.crashRoll;
      this.root.position.y = -Math.min(0.35, this.crashRoll * 0.25);
    } else {
      this.crashRoll = 0;
      this.root.position.y = 0;
    }
  }
}
