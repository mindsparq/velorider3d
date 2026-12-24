import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CockpitStyle, SpeedUnit } from '../core/types';
import { buildMotorcycle, buildRider, type MotorcycleModel, type RiderModel } from './models';
import { BlasterCannon } from './cannons';
import { COCKPIT_CANNON_MOUNT } from './camera';

/** Bakes several primitive transforms into one merged BufferGeometry (one draw call). */
function mergeParts(parts: Array<{
  geo: THREE.BufferGeometry;
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}>): THREE.BufferGeometry {
  const geos = parts.map(p => {
    let g = p.geo.clone();
    if (g.index) g = g.toNonIndexed();
    const pos = new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]);
    const r = p.rot ?? [0, 0, 0];
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]));
    const sc = p.scale ?? [1, 1, 1];
    g.applyMatrix4(new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(sc[0], sc[1], sc[2])));
    return g;
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

/**
 * First-person rider cockpit attached in front of the camera.
 * Features live 512x256 CanvasTexture dashboard (100 km/h amber ring, RPM bar, gear),
 * animated throttle twist & brake lever, customizable paint & gloves, and optional live mirror quads.
 */
export class CockpitView {
  public readonly group = new THREE.Group();
  private handlebarGroup = new THREE.Group();
  private rightGripGroup = new THREE.Group();
  private brakeLeverMesh: THREE.Mesh;
  private fairingMat: THREE.MeshStandardMaterial;
  private gloveMat: THREE.MeshStandardMaterial;
  private gloveAccentMat: THREE.MeshStandardMaterial;
  private mirrorLeftMat: THREE.MeshBasicMaterial;
  private mirrorRightMat: THREE.MeshBasicMaterial;
  private headlightBeam: THREE.Mesh;
  private rearAlertDot!: THREE.Mesh;
  private readonly leftCannon: BlasterCannon;
  private readonly rightCannon: BlasterCannon;
  private cannonTime = 0;
  // Face animation group
  private faceGroup: THREE.Group;
  private faceTexture: THREE.Texture | null = null;
  private scoldTimer = 0;
  private faceExpression = 'normal'; // normal, scolding
  private faceMesh: THREE.Mesh;

  private dashCanvas: HTMLCanvasElement;
  private dashCtx: CanvasRenderingContext2D;
  private dashTex: THREE.CanvasTexture;
  private lastDashKey = '';
  private lastDashTime = 0;

  constructor() {
    this.fairingMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.28, metalness: 0.52, envMapIntensity: 1.15 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#141b25', roughness: 0.52, metalness: 0.38 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#9aa7b8', roughness: 0.3, metalness: 0.85 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#101419', roughness: 0.9, metalness: 0.04 });
    this.gloveMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.74, metalness: 0.08 });
    this.gloveAccentMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.38 });

    // ---- Sculpted sportbike tank + shoulder fairing (merged into 1 paint mesh) ----
    const paintGeo = mergeParts([
      { geo: new RoundedBoxGeometry(0.62, 0.28, 0.90, 2, 0.11), pos: [0, -0.50, -0.98], rot: [0.18, 0, 0] },
      { geo: new RoundedBoxGeometry(0.22, 0.22, 0.60, 2, 0.09), pos: [-0.37, -0.47, -0.88], rot: [0.15, -0.26, 0.34] },
      { geo: new RoundedBoxGeometry(0.22, 0.22, 0.60, 2, 0.09), pos: [0.37, -0.47, -0.88], rot: [0.15, 0.26, -0.34] }
    ]);
    this.group.add(new THREE.Mesh(paintGeo, this.fairingMat));

    // ---- Dark trim: tank stripe, vents, instrument shroud, intake, dash bezel (1 mesh) ----
    const darkGeo = mergeParts([
      { geo: new RoundedBoxGeometry(0.15, 0.02, 0.68, 1, 0.008), pos: [0, -0.352, -0.965], rot: [0.18, 0, 0] },
      { geo: new RoundedBoxGeometry(0.12, 0.048, 0.17, 1, 0.02), pos: [-0.335, -0.405, -0.70], rot: [0.12, -0.32, 0.24] },
      { geo: new RoundedBoxGeometry(0.12, 0.048, 0.17, 1, 0.02), pos: [0.335, -0.405, -0.70], rot: [0.12, 0.32, -0.24] },
      { geo: new RoundedBoxGeometry(0.46, 0.14, 0.30, 2, 0.06), pos: [0, -0.36, -0.87], rot: [-0.2, 0, 0] },
      { geo: new RoundedBoxGeometry(0.16, 0.06, 0.10, 1, 0.028), pos: [0, -0.375, -0.705] },
      { geo: new RoundedBoxGeometry(0.385, 0.20, 0.026, 1, 0.03), pos: [0, -0.262, -0.705], rot: [-0.28, 0, 0] }
    ]);
    this.group.add(new THREE.Mesh(darkGeo, darkMat));

    // Low-profile smoked wind deflector (kept low-opacity so it never blocks the road)
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.20),
      new THREE.MeshStandardMaterial({ color: '#1e293b', transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.65, side: THREE.DoubleSide, depthWrite: false })
    );
    screen.position.set(0, -0.185, -0.86);
    screen.rotation.x = -0.95;
    this.group.add(screen);

    // Live CanvasTexture Dashboard (512x256)
    this.dashCanvas = document.createElement('canvas');
    this.dashCanvas.width = 512;
    this.dashCanvas.height = 256;
    this.dashCtx = this.dashCanvas.getContext('2d')!;
    this.dashTex = new THREE.CanvasTexture(this.dashCanvas);
    this.dashTex.colorSpace = THREE.SRGBColorSpace;
    const dashPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.165),
      new THREE.MeshBasicMaterial({ map: this.dashTex })
    );
    dashPanel.position.set(0, -0.258, -0.688);
    dashPanel.rotation.x = -0.28;
    this.group.add(dashPanel);

    // Face animation group (below the dashboard)
    this.faceGroup = new THREE.Group();
    this.faceGroup.position.set(0, -0.35, -0.72);
    this.group.add(this.faceGroup);

    // ---- Steering assembly (rotates with steer input) ----
    this.handlebarGroup.position.set(0, -0.31, -0.64);
    this.group.add(this.handlebarGroup);

    // Forged triple clamp, fork caps, clip-on bars, grips, bar-ends, brake perch (2 merged meshes)
    const metalParts: Parameters<typeof mergeParts>[0] = [
      { geo: new RoundedBoxGeometry(0.44, 0.048, 0.17, 1, 0.018), pos: [0, 0, 0] },
      { geo: new RoundedBoxGeometry(0.05, 0.04, 0.045, 1, 0.014), pos: [0.275, 0.004, 0.02] }
    ];
    const rubberParts: Parameters<typeof mergeParts>[0] = [];
    for (const side of [-1, 1] as const) {
      metalParts.push(
        { geo: new THREE.CylinderGeometry(0.032, 0.032, 0.035, 10), pos: [side * 0.185, 0.035, 0] },
        { geo: new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), pos: [side * 0.205, -0.004, 0.025], rot: [0, side * 0.15, Math.PI / 2] },
        { geo: new THREE.CylinderGeometry(0.029, 0.024, 0.03, 10), pos: [side * 0.438, -0.002, 0.045], rot: [0, 0, Math.PI / 2] }
      );
      rubberParts.push(
        { geo: new THREE.CylinderGeometry(0.007, 0.01, 0.165, 6), pos: [side * 0.385, 0.065, -0.025], rot: [0.22, 0, -side * 0.62] },
        { geo: new RoundedBoxGeometry(0.15, 0.074, 0.03, 2, 0.024), pos: [side * 0.425, 0.135, -0.075], rot: [-0.06, -side * 0.22, side * 0.10] }
      );
    }
    // Left grip (right grip twists separately inside rightGripGroup)
    rubberParts.push({ geo: new THREE.CylinderGeometry(0.025, 0.025, 0.15, 10), pos: [-0.358, -0.002, 0.045], rot: [0, 0, Math.PI / 2] });
    this.handlebarGroup.add(
      new THREE.Mesh(mergeParts(metalParts), metalMat),
      new THREE.Mesh(mergeParts(rubberParts), rubberMat)
    );

    // Left glove wrapped around the left grip (merged glove + separate knuckle guard)
    const leftGloveParts: Parameters<typeof mergeParts>[0] = [
      { geo: new RoundedBoxGeometry(0.125, 0.072, 0.115, 2, 0.03), pos: [-0.358, 0.022, 0.097] }
    ];
    for (let i = 0; i < 4; i++) {
      leftGloveParts.push({ geo: new RoundedBoxGeometry(0.03, 0.05, 0.078, 1, 0.012), pos: [-0.406 + i * 0.032, 0.006, 0.065] });
    }
    leftGloveParts.push({ geo: new RoundedBoxGeometry(0.036, 0.05, 0.062, 1, 0.014), pos: [-0.298, 0.0, 0.095] });
    const leftGuard = new THREE.Mesh(
      new RoundedBoxGeometry(0.105, 0.028, 0.07, 2, 0.012),
      this.gloveAccentMat
    );
    leftGuard.position.set(-0.358, 0.052, 0.10);
    this.handlebarGroup.add(new THREE.Mesh(mergeParts(leftGloveParts), this.gloveMat), leftGuard);

    // Right throttle grip + glove (twists on throttle, merged per material)
    this.rightGripGroup.position.set(0.358, -0.002, 0.045);
    const rGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.15, 10), rubberMat);
    rGrip.rotation.z = Math.PI / 2;
    const rightGloveParts: Parameters<typeof mergeParts>[0] = [
      { geo: new RoundedBoxGeometry(0.125, 0.072, 0.115, 2, 0.03), pos: [0, 0.024, 0.052] }
    ];
    for (let i = 0; i < 4; i++) {
      rightGloveParts.push({ geo: new RoundedBoxGeometry(0.03, 0.05, 0.078, 1, 0.012), pos: [-0.048 + i * 0.032, 0.008, 0.02] });
    }
    rightGloveParts.push({ geo: new RoundedBoxGeometry(0.036, 0.05, 0.062, 1, 0.014), pos: [-0.06, 0.002, 0.05] });
    const rightGuard = new THREE.Mesh(new RoundedBoxGeometry(0.105, 0.028, 0.07, 2, 0.012), this.gloveAccentMat);
    rightGuard.position.set(0, 0.054, 0.055);
    this.rightGripGroup.add(rGrip, new THREE.Mesh(mergeParts(rightGloveParts), this.gloveMat), rightGuard);
    this.handlebarGroup.add(this.rightGripGroup);

    // Front brake lever (squeezes on brake)
    this.brakeLeverMesh = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.014, 0.026, 1, 0.006), metalMat);
    this.brakeLeverMesh.position.set(0.345, 0.006, 0.002);

    // Face mesh (simple 3D head below dashboard)
    const faceGeo = new THREE.SphereGeometry(0.12, 16, 16);
    const faceMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5, metalness: 0.1 });
    this.faceMesh = new THREE.Mesh(faceGeo, faceMat);
    this.faceMesh.position.set(0, -0.4, -0.75);
    this.faceGroup.add(this.faceMesh);
    this.handlebarGroup.add(this.brakeLeverMesh);

    // Mirror glass: both panes share one material/texture and merge into 1 mesh
    this.mirrorLeftMat = new THREE.MeshBasicMaterial({ color: '#1b2434' });
    this.mirrorRightMat = this.mirrorLeftMat;
    // Panes sit slightly proud of each housing: build them in mirror-local space then offset +Z
    const mirrorLocal = (side: -1 | 1): Parameters<typeof mergeParts>[0][number] => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06, -side * 0.22, side * 0.10));
      const base = new THREE.Vector3(side * 0.425, 0.135, -0.075);
      const p = new THREE.Vector3(0, 0, 0.0185).applyQuaternion(q).add(base);
      return { geo: new THREE.PlaneGeometry(0.122, 0.05), pos: [p.x, p.y, p.z], rot: [-0.06, -side * 0.22, side * 0.10] };
    };
    const glassPanes = mergeParts([mirrorLocal(-1), mirrorLocal(1)]);
    this.handlebarGroup.add(new THREE.Mesh(glassPanes, this.mirrorLeftMat));

    // Small rear-threat alert LED on the right mirror (zero cost when live mirror is Off)
    const alertQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06, -0.22, 0.10));
    const alertPos = new THREE.Vector3(-0.052, -0.018, 0.0205).applyQuaternion(alertQuat).add(new THREE.Vector3(0.425, 0.135, -0.075));
    this.rearAlertDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.0085, 8),
      new THREE.MeshBasicMaterial({ color: '#ff2e43' })
    );
    this.rearAlertDot.position.copy(alertPos);
    this.rearAlertDot.quaternion.copy(alertQuat);
    this.rearAlertDot.visible = false;
    this.handlebarGroup.add(this.rearAlertDot);

    // Twin blaster cannons mounted on the front fairing, either side of the dash.
    // Their barrels point down the road and visibly fire when the auto-blaster
    // or manual blaster shoots, so tracers clearly leave the bike's own guns.
    const mountParts: Parameters<typeof mergeParts>[0] = [];
    for (const side of [-1, 1] as const) {
      mountParts.push({
        geo: new RoundedBoxGeometry(0.105, 0.045, 0.11, 1, 0.015),
        pos: [side * (COCKPIT_CANNON_MOUNT.x - 0.045), COCKPIT_CANNON_MOUNT.y - 0.035, COCKPIT_CANNON_MOUNT.z + 0.035]
      });
    }
    this.group.add(new THREE.Mesh(mergeParts(mountParts), darkMat));
    this.leftCannon = new BlasterCannon('#f59e0b', 0.95);
    this.rightCannon = new BlasterCannon('#f59e0b', 0.95);
    this.leftCannon.root.position.set(-COCKPIT_CANNON_MOUNT.x, COCKPIT_CANNON_MOUNT.y, COCKPIT_CANNON_MOUNT.z);
    this.rightCannon.root.position.set(COCKPIT_CANNON_MOUNT.x, COCKPIT_CANNON_MOUNT.y, COCKPIT_CANNON_MOUNT.z);
    this.group.add(this.leftCannon.root, this.rightCannon.root);

    // Night headlight beam cone (wide, subtle additive glow so no hard ring appears at the horizon)
    this.headlightBeam = new THREE.Mesh(
      new THREE.ConeGeometry(6.5, 58, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: '#fff8d6', transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.headlightBeam.rotation.x = Math.PI / 2;
    this.headlightBeam.position.set(0, -1.1, -30);
    this.headlightBeam.visible = false;
    this.group.add(this.headlightBeam);
  }

  public setCustomization(paintHex: string, gloveHex: string, gloveAccentHex: string, style: CockpitStyle): void {
    this.fairingMat.color.set(paintHex);
    this.leftCannon.setAccent(paintHex);
    this.rightCannon.setAccent(paintHex);
    this.gloveMat.color.set(gloveHex);
    this.gloveAccentMat.color.set(gloveAccentHex);
    // Subtle posture variation by archetype
    const yMap: Record<CockpitStyle, number> = {
      scooter: 0.02, naked: 0.0, cruiser: 0.04, sport: -0.035, adventure: 0.03
    };
    this.handlebarGroup.position.y = -0.31 + yMap[style];
  }

  public setHeadlight(active: boolean, highBeam: boolean): void {
    this.headlightBeam.visible = active;
    if (active) {
      const m = this.headlightBeam.material as THREE.MeshBasicMaterial;
      m.opacity = highBeam ? 0.075 : 0.035;
      this.headlightBeam.scale.set(highBeam ? 1.25 : 1.0, highBeam ? 1.35 : 1.0, 1.0);
    }
  }

  public setMirrorTexture(tex: THREE.Texture | null): void {
    if (tex) {
      this.mirrorLeftMat.map = tex;
      this.mirrorRightMat.map = tex;
      this.mirrorLeftMat.color.set('#ffffff');
      this.mirrorRightMat.color.set('#ffffff');
    } else {
      this.mirrorLeftMat.map = null;
      this.mirrorRightMat.map = null;
      this.mirrorLeftMat.color.set('#1a2333');
      this.mirrorRightMat.color.set('#1a2333');
    }
    this.mirrorLeftMat.needsUpdate = true;
    this.mirrorRightMat.needsUpdate = true;
  }

  public setRearAlert(active: boolean): void {
    this.rearAlertDot.visible = active;
  }

  /** Fire the left (-1) or right (+1) cockpit cannon: recoil, flash, aim swing. */
  public fireBlaster(side: -1 | 1, aimYaw = 0): void {
    (side < 0 ? this.leftCannon : this.rightCannon).fire(aimYaw);
  }

  public resetWeapons(): void {
    this.leftCannon.reset();
    this.rightCannon.reset();
  }

  public update(
    steer: number,
    throttle: number,
    brake: number,
    speedKmh: number,
    gear: number,
    rpmNorm: number,
    wheelieActive: boolean,
    highBeam: boolean,
    unit: SpeedUnit,
    nowMs: number,
    dt = 1 / 60,
    blasterNorm = 1
  ): void {
    // Cannon animation must run every frame (before the dashboard dirty-check).
    this.cannonTime += dt;
    this.leftCannon.update(dt, blasterNorm, this.cannonTime);
    this.rightCannon.update(dt, blasterNorm, this.cannonTime);
    this.handlebarGroup.rotation.y = -steer * 0.18;
    this.rightGripGroup.rotation.x = -throttle * 0.34;
    this.brakeLeverMesh.rotation.y = -brake * 0.25;

    // Dirty-checked CanvasTexture dashboard redraw (max ~18 Hz)
    const displaySpd = unit === 'mph' ? Math.round(speedKmh * 0.621371) : Math.round(speedKmh);
    const rpmBucket = Math.round(rpmNorm * 20);
    const key = `${displaySpd}|${gear}|${rpmBucket}|${wheelieActive ? 1 : 0}|${highBeam ? 1 : 0}|${unit}`;
    if (key === this.lastDashKey || nowMs - this.lastDashTime < 55) return;
    this.lastDashKey = key;
    this.lastDashTime = nowMs;

    const ctx = this.dashCtx;
    ctx.fillStyle = '#0c111b';
    ctx.fillRect(0, 0, 512, 256);

    // Subtle cockpit border & >100 km/h telemetry amber highlight
    const bonusActive = speedKmh >= 100;
    ctx.strokeStyle = bonusActive ? '#f59e0b' : '#334155';
    ctx.lineWidth = bonusActive ? 10 : 6;
    ctx.strokeRect(8, 8, 496, 240);

    // RPM bar across top
    const bars = 18;
    const lit = Math.round(rpmNorm * bars);
    for (let i = 0; i < bars; i++) {
      ctx.fillStyle = i < lit
        ? (i >= 14 ? '#ef4444' : i >= 10 ? '#f59e0b' : '#22d3ee')
        : '#1e293b';
      ctx.fillRect(32 + i * 25, 28, 19, 32);
    }

    // Main speed digit
    ctx.fillStyle = bonusActive ? '#fbbf24' : '#f8fafc';
    ctx.font = 'bold 118px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(displaySpd).padStart(3, '0'), 230, 178);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(unit === 'mph' ? 'MPH' : 'KM/H', 230, 218);

    // Gear box on right
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(380, 92, 92, 118);
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 78px monospace';
    ctx.fillText(speedKmh < 1 ? 'N' : String(gear), 426, 172);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('GEAR', 426, 200);

    // Status pills
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = bonusActive ? '#fbbf24' : '#334155';
    ctx.fillText('100+ BONUS', 32, 224);

    if (wheelieActive) {
      ctx.fillStyle = '#fb923c';
      ctx.fillText('WHEELIE', 32, 92);
    }
    if (highBeam) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('BEAM', 145, 92);
    }

    this.dashTex.needsUpdate = true;

    // Face scolding animation: show scolding expression when wrong way or crashed
    if (this.faceMesh) {
      // @ts-ignore MeshStandardMaterial.color
      const faceMat = this.faceMesh.material;
      if (this.scoldTimer > 0) {
        // @ts-ignore
        this.scoldTimer -= dt;
        this.faceExpression = 'scolding';
        // @ts-ignore
        faceMat.color.set('#ff5555');
      } else {
        this.faceExpression = 'normal';
        // @ts-ignore
        faceMat.color.set('#f59e0b');
      }
      // @ts-ignore
      if (this.faceExpression === 'scolding') {
        // @ts-ignore
        faceMat.color.set(`#ff${Math.round(55 * (0.5 + 0.5 * Math.sin(this.scoldTimer * 3 + Math.PI))).toString(16).padStart(2, '0')}${Math.round(55 * (0.5 + 0.5 * Math.sin(this.scoldTimer * 3 + Math.PI))).toString(16).padStart(2, '0')}${Math.round(55 * (0.5 + 0.5 * Math.sin(this.scoldTimer * 3 + Math.PI))).toString(16).padStart(2, '0')}`);
      }
    }

  }
}

/**
 * Full 3D Showroom with the detailed procedural motorcycle, standing
 * human rider, lit studio turntable and customization-aware materials.
 */
export class ShowroomBikeView {
  public readonly group = new THREE.Group();
  private spin = new THREE.Group();
  private bikeHolder = new THREE.Group();
  private riderHolder = new THREE.Group();
  private bike: MotorcycleModel | null = null;
  private rider: RiderModel | null = null;
  private ringMat: THREE.MeshBasicMaterial;
  private lastPaint = '';
  private lastGlove = '';
  private lastStyle: CockpitStyle | null = null;
  private time = 0;

  constructor() {
    // Studio floor, turntable podium and glowing rings
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(9.5, 56),
      new THREE.MeshStandardMaterial({ color: '#0c121d', roughness: 0.34, metalness: 0.55 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.09;

    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(2.55, 2.78, 0.16, 48),
      new THREE.MeshStandardMaterial({ color: '#1b2230', roughness: 0.32, metalness: 0.55 })
    );
    podium.position.y = -0.08;

    const top = new THREE.Mesh(
      new THREE.CircleGeometry(2.53, 48),
      new THREE.MeshStandardMaterial({ color: '#101621', roughness: 0.46, metalness: 0.4 })
    );
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.003;

    this.ringMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.42, 64), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.008;

    const ring2 = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 0.99, 56),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.5, toneMapped: false })
    );
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.009;

    // Vertical studio light bars (single instanced draw call)
    const barMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.13, 4.8, 0.13),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, toneMapped: false }),
      7
    );
    const barColors = ['#38bdf8', '#f59e0b', '#e2e8f0', '#a78bfa', '#22d3ee', '#f472b6', '#fbbf24'];
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + i * (2.4 / 6);
      d.position.set(Math.sin(a) * 5.8, 2.45, -Math.cos(a) * 5.8);
      d.rotation.set(0, a, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      barMesh.setMatrixAt(i, d.matrix);
      barMesh.setColorAt(i, c.set(barColors[i]));
    }
    barMesh.instanceMatrix.needsUpdate = true;
    if (barMesh.instanceColor) barMesh.instanceColor.needsUpdate = true;

    this.spin.add(this.bikeHolder, this.riderHolder);
    this.group.add(floor, podium, top, ring, ring2, barMesh, this.spin);
  }

  private clearHolder(holder: THREE.Group): void {
    holder.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry?.dispose();
    });
    holder.clear();
  }

  public setCustomization(paintHex: string, gloveHex: string, style: CockpitStyle): void {
    if (paintHex === this.lastPaint && gloveHex === this.lastGlove && style === this.lastStyle) return;
    this.lastPaint = paintHex;
    this.lastGlove = gloveHex;
    this.lastStyle = style;

    this.ringMat.color.set(paintHex);
    this.clearHolder(this.bikeHolder);
    this.clearHolder(this.riderHolder);

    // Detailed motorcycle (front three-quarter toward the studio camera)
    const bike = buildMotorcycle(paintHex);
    bike.root.rotation.y = Math.PI + 0.62;
    this.bikeHolder.add(bike.root);
    this.bike = bike;

    // Detailed standing rider next to the motorcycle
    const rider = buildRider({ paintHex, gloveHex, pose: 'standing' });
    rider.root.position.set(-0.62, 0, 0.2);
    rider.root.rotation.y = Math.PI + 0.34;
    this.riderHolder.add(rider.root);
    this.rider = rider;

    // Silhouette variation per bike archetype
    const scaleZ = style === 'cruiser' ? 1.16 : style === 'scooter' ? 0.86 : style === 'adventure' ? 1.08 : 1.0;
    const scaleY = style === 'adventure' ? 1.1 : style === 'cruiser' ? 0.9 : 1.0;
    this.bikeHolder.scale.set(1, scaleY, scaleZ);
    this.bikeHolder.position.set(0.42, 0, 0.02);
    this.riderHolder.position.set(0, 0, -0.05);
  }

  public setRotation(yawRad: number): void {
    this.spin.rotation.y = yawRad;
  }

  public update(dt: number, _nowSec: number): void {
    this.time += dt;
    if (this.rider) {
      this.rider.upper.rotation.x = Math.sin(this.time * 1.5) * 0.018;
      this.rider.upper.rotation.z = Math.sin(this.time * 0.85) * 0.012;
    }
  }
}
