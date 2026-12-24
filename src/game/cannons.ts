import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Bike-mounted blaster cannon shared by the first-person cockpit and the 3D
 * motorcycle model (third-person / cinematic / showroom).
 *
 * Local axes: barrel points toward -Z (forward), +Z is toward the rider so
 * recoil simply kicks the barrel group along +Z. The muzzle tip sits at
 * (0, 0, -CANNON_MUZZLE_Z) which the engine mirrors in `camera.ts` when it
 * launches tracer bolts from the visible barrel.
 */

export const CANNON_MUZZLE_Z = 0.5;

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

function plain(geo: THREE.BufferGeometry, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  let g = geo.clone();
  if (g.index) g = g.toNonIndexed();
  if (matrix) g.applyMatrix4(matrix);
  return g;
}

export class BlasterCannon {
  /** Mount pivot. Position it on the fairing; rotation.y is driven by aiming. */
  public readonly root = new THREE.Group();
  private readonly barrel = new THREE.Group();
  private readonly flash: THREE.Mesh;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly flashMat: THREE.MeshBasicMaterial;
  private readonly glowBase = new THREE.Color('#22d3ee');
  private recoilT = 0;
  private flashTime = 0;
  private aimYaw = 0;
  private aimTarget = 0;
  private readonly flashDuration = 0.09;
  private readonly baseScale: number;
  private readonly machineGun: THREE.Group;

  constructor(paintHex = '#f59e0b', scale = 1) {
    this.baseScale = scale;
    const hull = '#273244';
    const rail = '#1e293b';
    const steel = '#9aa7b8';
    const dark = '#0f172a';

    const bodyGeo = mergeColored([
      // Housing
      { geo: new RoundedBoxGeometry(0.135, 0.115, 0.30, 2, 0.03), color: hull, matrix: trs(0, 0, -0.03) },
      // Mounting clamp (sits on the bike/cockpit fairing)
      { geo: new RoundedBoxGeometry(0.075, 0.085, 0.15, 1, 0.02), color: rail, matrix: trs(0, -0.075, 0.02) },
      // Side cooling fins
      { geo: new THREE.BoxGeometry(0.018, 0.10, 0.07), color: rail, matrix: trs(-0.072, 0.0, -0.10) },
      { geo: new THREE.BoxGeometry(0.018, 0.10, 0.07), color: rail, matrix: trs(0.072, 0.0, -0.10) },
      // Receiver, barrel, muzzle brake
      { geo: new THREE.CylinderGeometry(0.062, 0.068, 0.15, 10).rotateX(Math.PI / 2), color: dark, matrix: trs(0, 0, -0.18) },
      { geo: new THREE.CylinderGeometry(0.034, 0.038, 0.26, 10).rotateX(Math.PI / 2), color: steel, matrix: trs(0, 0, -0.31) },
      { geo: new THREE.CylinderGeometry(0.056, 0.056, 0.075, 10).rotateX(Math.PI / 2), color: dark, matrix: trs(0, 0, -0.445) }
    ]);
    this.barrel.add(new THREE.Mesh(
      bodyGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55, envMapIntensity: 1.15 })
    ));
    // Paint accent plate on top (separate material so repainting is cheap)
    this.accentMat = new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.34, metalness: 0.5, envMapIntensity: 1.15 });
    const accentMesh = new THREE.Mesh(new RoundedBoxGeometry(0.095, 0.028, 0.22, 1, 0.012), this.accentMat);
    accentMesh.position.set(0, 0.068, -0.03);
    this.barrel.add(accentMesh);

    // Glowing energy coils + side cells + bore glow (one additive-bright basic mesh)
    const coilA = plain(new THREE.CylinderGeometry(0.052, 0.052, 0.022, 10).rotateX(Math.PI / 2), trs(0, 0, -0.215));
    const coilB = plain(new THREE.CylinderGeometry(0.046, 0.046, 0.022, 10).rotateX(Math.PI / 2), trs(0, 0, -0.265));
    const coilC = plain(new THREE.CylinderGeometry(0.04, 0.04, 0.022, 10).rotateX(Math.PI / 2), trs(0, 0, -0.315));
    const cellL = plain(new RoundedBoxGeometry(0.03, 0.07, 0.14, 1, 0.01), trs(-0.082, 0, -0.04));
    const cellR = plain(new RoundedBoxGeometry(0.03, 0.07, 0.14, 1, 0.01), trs(0.082, 0, -0.04));
    const bore = plain(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 10).rotateX(Math.PI / 2), trs(0, 0, -0.485));
    const glowGeo = mergeGeometries([coilA, coilB, coilC, cellL, cellR, bore], false) ?? new THREE.BufferGeometry();
    for (const g of [coilA, coilB, coilC, cellL, cellR, bore]) g.dispose();
    this.glowMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', toneMapped: false });
    this.barrel.add(new THREE.Mesh(glowGeo, this.glowMat));

    // Muzzle flash burst: bright star core + forward cone
    const flashGeo = mergeColored([
      { geo: new THREE.IcosahedronGeometry(0.08, 1), color: '#ffffff', matrix: trs(0, 0, 0) },
      { geo: new THREE.ConeGeometry(0.105, 0.38, 8).rotateX(-Math.PI / 2), color: '#5eead4', matrix: trs(0, 0, -0.20) },
      { geo: new THREE.ConeGeometry(0.055, 0.24, 6).rotateX(-Math.PI / 2), color: '#ffffff', matrix: trs(0, 0, -0.13) }
    ]);
    this.flashMat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    });
    this.flash = new THREE.Mesh(flashGeo, this.flashMat);
    this.flash.position.set(0, 0, -CANNON_MUZZLE_Z);
    this.flash.visible = false;
    this.barrel.add(this.flash);

    this.root.add(this.barrel);
    // Machine gun pod with dual barrels (rapid-fire supplemental weapon)
    this.machineGun = new THREE.Group();
    this.machineGun.position.set(0.15, -0.2, -0.6); // right side of fairing
    const mgBarrel1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.02, 0.12, 6),
      new THREE.MeshBasicMaterial({ color: '#ff0000', toneMapped: false })
    );
    const mgBarrel2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.02, 0.12, 6),
      new THREE.MeshBasicMaterial({ color: '#ff0000', toneMapped: false })
    );
    mgBarrel1.rotation.x = Math.PI / 2;
    mgBarrel2.rotation.x = Math.PI / 2;
    mgBarrel2.position.x = 0.04;
    this.machineGun.add(mgBarrel1, mgBarrel2);
    this.root.add(this.machineGun);
    this.root.scale.setScalar(scale);
  }

  public setAccent(paintHex: string): void {
    this.accentMat.color.set(paintHex);
  }

  /** Kick recoil + muzzle flash and swing the barrel toward `aimYaw` (rad, + = +X). */
  public fire(aimYaw = 0): void {
    this.flashTime = this.flashDuration;
    this.recoilT = 1;
    this.aimTarget = Math.max(-0.45, Math.min(0.45, aimYaw));
    this.flash.rotation.z = (Math.random() - 0.5) * 0.9;
  }

  /** Fire machine gun: rapid-fire bursts with muzzle flash. */
  public fireMachineGun(): void {
    this.machineGun.children.forEach((barrel, i) => {
      // Quick muzzle flash scale animation
      barrel.scale.set(0.5, 0.5, barrel.scale.z);
      setTimeout(() => {
        barrel.scale.set(0.2, 0.2, barrel.scale.z);
      }, 20 * i);
    });
  }

  /** Animate aim, recoil, flash and energy-coil glow. `energyNorm` is 0..1 blaster charge. */
  public update(dt: number, energyNorm = 1, timeSec = 0): void {
    this.flashTime = Math.max(0, this.flashTime - dt);
    this.recoilT = Math.max(0, this.recoilT - dt * 9.5);
    this.aimTarget *= Math.pow(0.02, dt);
    this.aimYaw += (this.aimTarget - this.aimYaw) * Math.min(1, dt * 18);
    this.root.rotation.y = -this.aimYaw;
    const kick = this.recoilT * this.recoilT;
    this.barrel.position.z = kick * 0.10;
    this.barrel.rotation.x = kick * 0.09;
    const flashing = this.flashTime > 0;
    this.flash.visible = flashing;
    if (flashing) {
      const k = this.flashTime / this.flashDuration;
      const s = (0.75 + (1 - k) * 0.95) / this.baseScale;
      this.flash.scale.set(s, s, s * (0.9 + (1 - k) * 0.8));
      this.flashMat.opacity = 0.55 + 0.45 * k;
    }
    const e = Math.max(0, Math.min(1, energyNorm));
    const pulse = 0.85 + Math.sin(timeSec * 5.2) * 0.08;
    const bright = (0.26 + 0.74 * e) * pulse + (flashing ? 1.0 : 0);
    this.glowMat.color.copy(this.glowBase).multiplyScalar(bright);
  }

  /** Restore idle visual state (garage, run end). */
  public reset(): void {
    this.flashTime = 0;
    this.recoilT = 0;
    this.aimYaw = 0;
    this.aimTarget = 0;
    this.flash.visible = false;
    this.root.rotation.y = 0;
    this.barrel.position.z = 0;
    this.barrel.rotation.x = 0;
    this.glowMat.color.copy(this.glowBase);
  }
}
