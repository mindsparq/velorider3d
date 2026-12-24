import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * External Skinned 3D Rider loaded from `public/models/rider.glb` (Mixamo Xbot rig).
 *
 * Verified bone names in `public/models/rider.glb`:
 *   mixamorig:Hips, Spine, Spine1, Spine2, Neck, Head,
 *   Left/RightShoulder, Arm, ForeArm, Hand, UpLeg, Leg, Foot, ToeBase
 * Verified embedded clips:
 *   agree, headShake, idle, run, sad_pose, sneak_pose, walk
 *
 * Combines real skeletal `AnimationMixer` playback (e.g. `walk`, `idle`, plus
 * any custom `dance`/`victory` clip dropped into a replacement `.glb`) with
 * smooth quaternion-slerp bone poses for sportbike riding, warning flinches,
 * jump/land suspension, fist-pump cheers, realistic dismount/remount, grabbing
 * the Mega Power Core, and an energetic 128 BPM Happy Victory 3D Dance.
 */

export type RiderAnimState =
  | 'ride'
  | 'warn_flinch'
  | 'jump'
  | 'land'
  | 'wheelie'
  | 'cheer'
  | 'dismount'
  | 'walk_to_power'
  | 'grab_power'
  | 'happy_dance'
  | 'remount'
  | 'crash';

export interface RiderAnimInput {
  dt: number;
  state: RiderAnimState;
  stateT: number; // 0..1 progress inside phase when applicable
  speedKmh: number;
  steer: number;
  throttle: number;
  brake: number;
  leanRad: number;
  wheeliePitch: number;
}

const BONE_NAMES = {
  hips: 'mixamorig:Hips',
  spine: 'mixamorig:Spine',
  spine1: 'mixamorig:Spine1',
  spine2: 'mixamorig:Spine2',
  neck: 'mixamorig:Neck',
  head: 'mixamorig:Head',
  lShoulder: 'mixamorig:LeftShoulder',
  lArm: 'mixamorig:LeftArm',
  lForeArm: 'mixamorig:LeftForeArm',
  lHand: 'mixamorig:LeftHand',
  rShoulder: 'mixamorig:RightShoulder',
  rArm: 'mixamorig:RightArm',
  rForeArm: 'mixamorig:RightForeArm',
  rHand: 'mixamorig:RightHand',
  lUpLeg: 'mixamorig:LeftUpLeg',
  lLeg: 'mixamorig:LeftLeg',
  lFoot: 'mixamorig:LeftFoot',
  rUpLeg: 'mixamorig:RightUpLeg',
  rLeg: 'mixamorig:RightLeg',
  rFoot: 'mixamorig:RightFoot'
} as const;

type BoneKey = keyof typeof BONE_NAMES;

const _e = new THREE.Euler(0, 0, 0, 'XYZ');
const _q = new THREE.Quaternion();

function setEuler(out: THREE.Quaternion, x: number, y: number, z: number): THREE.Quaternion {
  _e.set(x, y, z, 'XYZ');
  return out.setFromEuler(_e);
}

export class SkinnedRiderRig {
  public readonly root = new THREE.Group();
  private model: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private activeClip = '';
  private bones = new Map<BoneKey, THREE.Bone>();
  private restQuats = new Map<BoneKey, THREE.Quaternion>();
  private restHipsY = 0;
  private helmetGroup: THREE.Group | null = null;
  private helmetPaintMat: THREE.MeshStandardMaterial | null = null;
  private surfaceMat: THREE.MeshStandardMaterial | null = null;
  private jointMat: THREE.MeshStandardMaterial | null = null;
  private loaded = false;
  private failed = false;
  private time = 0;
  private paintHex = '#f5a623';
  private gloveHex = '#1f2937';
  private onReady?: () => void;

  constructor(opts: { paintHex: string; gloveHex: string; modelUrl?: string; onReady?: () => void }) {
    this.paintHex = opts.paintHex;
    this.gloveHex = opts.gloveHex;
    this.onReady = opts.onReady;
    this.root.visible = false;
    if (typeof window !== 'undefined') {
      this.load(opts.modelUrl ?? './models/rider.glb');
    }
  }

  public isLoaded(): boolean {
    return this.loaded;
  }

  public hasFailed(): boolean {
    return this.failed;
  }

  private load(url: string): void {
    const loader = new GLTFLoader();
    loader.load(
      url,
      gltf => {
        try {
          const clone = SkeletonUtils.clone(gltf.scene) as THREE.Object3D;

          // Normalize standing height to ~1.74m after updating world matrices!
          clone.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(clone);
          const height = Math.max(0.1, box.max.y - box.min.y);
          const scale = 1.74 / height;
          clone.scale.setScalar(scale);
          clone.position.set(0, -box.min.y * scale, 0);
          clone.updateMatrixWorld(true);

          // Rotate to face -Z (motorcycle forward axis in VeloRider 3D).
          clone.rotation.y = Math.PI;
          clone.updateMatrixWorld(true);

          // Style Xbot materials to match an armored motorsport racing suit.
          clone.traverse(obj => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.frustumCulled = false;
              mesh.castShadow = false;
              mesh.receiveShadow = false;
              const mat = mesh.material as THREE.MeshStandardMaterial;
              if (mat && mat.name?.includes('Joints')) {
                const jm = mat.clone();
                jm.color.set('#141a24');
                jm.roughness = 0.48;
                jm.metalness = 0.65;
                mesh.material = jm;
                this.jointMat = jm;
              } else if (mat) {
                const sm = mat.clone();
                sm.color.set(this.paintHex);
                sm.roughness = 0.34;
                sm.metalness = 0.32;
                mesh.material = sm;
                this.surfaceMat = sm;
              }
            }
          });

          // Cache verified Mixamo bones & rest quaternions
          for (const [key, boneName] of Object.entries(BONE_NAMES) as [BoneKey, string][]) {
            const node = clone.getObjectByName(boneName);
            if (node && (node as THREE.Bone).isBone) {
              const bone = node as THREE.Bone;
              this.bones.set(key, bone);
              this.restQuats.set(key, bone.quaternion.clone());
              if (key === 'hips') this.restHipsY = bone.position.y;
            }
          }

          // Attach painted 3D racing helmet scaled properly against Mixamo's cm armature (0.01)!
          const headBone = this.bones.get('head');
          if (headBone) {
            const worldScale = new THREE.Vector3();
            headBone.getWorldScale(worldScale);
            const invS = 1 / Math.max(0.001, worldScale.y);
            const hg = this.buildHelmet(this.paintHex);
            hg.position.set(0, 0.095 * invS, 0.012 * invS);
            hg.scale.setScalar(invS);
            headBone.add(hg);
            this.helmetGroup = hg;
          }

          // Bind AnimationMixer for embedded Mixamo clips (`idle`, `walk`, `run`, etc.)
          this.mixer = new THREE.AnimationMixer(clone);
          for (const clip of gltf.animations) {
            const key = clip.name.toLowerCase();
            this.actions.set(key, this.mixer.clipAction(clip));
          }

          this.model = clone;
          this.root.add(clone);
          this.loaded = true;
          console.info(`[SkinnedRiderRig] ready (bones=${this.bones.size}, clips=${this.actions.size})`);
          this.onReady?.();
        } catch (err) {
          console.warn('[SkinnedRiderRig] setup failed, using procedural rider fallback', err);
          this.failed = true;
        }
      },
      undefined,
      err => {
        console.warn('[SkinnedRiderRig] could not load rider.glb, using procedural rider fallback', err);
        this.failed = true;
      }
    );
  }

  private buildHelmet(paintHex: string): THREE.Group {
    const g = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({
      color: paintHex,
      roughness: 0.2,
      metalness: 0.52,
      envMapIntensity: 1.35
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#0b172a',
      roughness: 0.06,
      metalness: 0.85,
      envMapIntensity: 1.6
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.28,
      metalness: 0.2
    });
    this.helmetPaintMat = paintMat;

    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), paintMat);
    shell.scale.set(1.0, 1.05, 1.14);
    g.add(shell);

    const chin = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.09, 0.14, 2, 0.04), paintMat);
    chin.position.set(0, -0.078, 0.10);
    chin.rotation.x = -0.15;
    g.add(chin);

    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.142, 16, 10), visorMat);
    visor.scale.set(0.92, 0.52, 0.94);
    visor.position.set(0, 0.014, 0.032);
    g.add(visor);

    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.016, 6, 16, Math.PI), stripeMat);
    stripe.rotation.y = Math.PI / 2;
    stripe.scale.set(1.13, 1.05, 1.0);
    g.add(stripe);

    const spoiler = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.038, 0.095, 2, 0.014), paintMat);
    spoiler.position.set(0, 0.035, -0.155);
    spoiler.rotation.x = 0.4;
    g.add(spoiler);

    return g;
  }

  public setColors(paintHex: string, gloveHex: string): void {
    this.paintHex = paintHex;
    this.gloveHex = gloveHex;
    this.surfaceMat?.color.set(paintHex);
    this.helmetPaintMat?.color.set(paintHex);
    if (this.jointMat) this.jointMat.color.set(gloveHex === '#1f2937' ? '#141a24' : '#18202c');
  }

  private playClip(name: string, fade = 0.18, speed = 1.0): boolean {
    if (!this.mixer) return false;
    const action = this.actions.get(name.toLowerCase());
    if (!action) return false;
    if (this.activeClip === name.toLowerCase()) {
      action.timeScale = speed;
      return true;
    }
    const prev = this.activeClip ? this.actions.get(this.activeClip) : undefined;
    action.reset().setEffectiveWeight(1).setEffectiveTimeScale(speed).play();
    if (prev && prev !== action) action.crossFadeFrom(prev, fade, true);
    this.activeClip = name.toLowerCase();
    return true;
  }

  private stopClips(): void {
    if (!this.activeClip) return;
    const prev = this.actions.get(this.activeClip);
    prev?.fadeOut(0.14);
    this.activeClip = '';
  }

  private blendBone(key: BoneKey, rx: number, ry: number, rz: number, alpha: number): void {
    const bone = this.bones.get(key);
    const rest = this.restQuats.get(key);
    if (!bone || !rest) return;
    setEuler(_q, rx, ry, rz);
    _q.premultiply(rest);
    bone.quaternion.slerp(_q, Math.max(0, Math.min(1, alpha)));
  }

  private resetBones(alpha: number): void {
    for (const [key, bone] of this.bones) {
      const rest = this.restQuats.get(key);
      if (rest) bone.quaternion.slerp(rest, alpha);
    }
  }

  public update(inp: RiderAnimInput): void {
    if (!this.loaded || !this.model) return;
    const dt = Math.max(0.001, Math.min(0.05, inp.dt));
    this.time += dt;
    const blend = Math.min(1, dt * 11);

    const hips = this.bones.get('hips');

    // Use real Mixamo walk clip when walking to/from the Mega Power Core pedestal.
    if (inp.state === 'walk_to_power') {
      this.playClip('walk', 0.16, 1.35);
      this.mixer?.update(dt);
      this.model.position.y = 0;
      return;
    }

    // If a custom GLB supplies a real `dance` or `victory` clip, play it natively!
    if (inp.state === 'happy_dance') {
      if (this.playClip('dance', 0.15, 1.0) || this.playClip('victory', 0.15, 1.0)) {
        this.mixer?.update(dt);
        return;
      }
      // Otherwise drive a super-lively 128 BPM full-body Mixamo Victory Dance!
      this.stopClips();
      const beat = this.time * Math.PI * 2 * (128 / 60);
      const bounce = Math.abs(Math.sin(beat));
      const sway = Math.sin(beat * 0.5);
      const hop = inp.stateT > 0.32 && inp.stateT < 0.68 ? Math.sin(((inp.stateT - 0.32) / 0.36) * Math.PI) * 0.28 : 0;

      this.model.position.y = bounce * 0.065 + hop;
      if (hips) hips.position.y = this.restHipsY - bounce * 5.0;

      this.blendBone('hips', 0.06, sway * 0.32, sway * 0.12, blend);
      this.blendBone('spine', -0.05 + bounce * 0.08, -sway * 0.28, -sway * 0.08, blend);
      this.blendBone('spine1', -0.06, sway * 0.22, 0, blend);
      this.blendBone('head', -0.14 + bounce * 0.16, sway * 0.18, -sway * 0.1, blend);

      // Alternating high celebratory fist-pumps!
      const pL = Math.max(0, Math.sin(beat));
      const pR = Math.max(0, Math.sin(beat + Math.PI));
      this.blendBone('lArm', -1.85 - pL * 0.65, 0.25, -0.55 - pL * 0.2, blend);
      this.blendBone('lForeArm', -0.55 + pL * 0.25, 0, -0.45, blend);
      this.blendBone('rArm', -1.85 - pR * 0.65, -0.25, 0.55 + pR * 0.2, blend);
      this.blendBone('rForeArm', -0.55 + pR * 0.25, 0, 0.45, blend);

      // Bouncy knees
      const knee = 0.22 + bounce * 0.28;
      this.blendBone('lUpLeg', -knee, 0, 0.12, blend);
      this.blendBone('lLeg', knee * 1.4, 0, 0, blend);
      this.blendBone('rUpLeg', -knee, 0, -0.12, blend);
      this.blendBone('rLeg', knee * 1.4, 0, 0, blend);
      return;
    }

    // All other states use smooth bone slerp directly over rest pose.
    this.stopClips();
    if (hips) hips.position.y = this.restHipsY;
    this.model.position.y = 0;

    if (inp.state === 'dismount' || inp.state === 'remount') {
      const k = inp.state === 'dismount' ? inp.stateT : 1 - inp.stateT;
      const swing = Math.sin(k * Math.PI);
      this.model.position.y = 0.12 * (1 - k);
      this.blendBone('spine', -0.25 * (1 - k), 0.18 * swing, 0, blend);
      this.blendBone('lUpLeg', -0.85 * (1 - k), 0, 0.15, blend);
      this.blendBone('lLeg', 1.15 * (1 - k), 0, 0, blend);
      this.blendBone('rUpLeg', -0.85 * (1 - k) - 0.55 * swing, -0.35 * swing, -0.38 * swing, blend);
      this.blendBone('rLeg', 1.05 * (1 - k) + 0.45 * swing, 0, 0, blend);
      this.blendBone('lArm', -0.35, 0, -0.18, blend);
      this.blendBone('rArm', -0.35, 0, 0.18, blend);
      return;
    }

    if (inp.state === 'grab_power') {
      const reach = Math.sin(Math.min(1, inp.stateT * 1.3) * Math.PI * 0.5);
      this.blendBone('spine', 0.28 * reach, 0, 0, blend);
      this.blendBone('head', -0.18 * reach, 0, 0, blend);
      this.blendBone('lArm', -1.25 * reach, 0.2, -0.22, blend);
      this.blendBone('lForeArm', -0.35, 0, 0, blend);
      this.blendBone('rArm', -1.25 * reach, -0.2, 0.22, blend);
      this.blendBone('rForeArm', -0.35, 0, 0, blend);
      this.blendBone('lUpLeg', -0.2, 0, 0.08, blend);
      this.blendBone('lLeg', 0.35, 0, 0, blend);
      this.blendBone('rUpLeg', -0.2, 0, -0.08, blend);
      this.blendBone('rLeg', 0.35, 0, 0, blend);
      return;
    }

    if (inp.state === 'crash') {
      this.model.position.y = -0.15;
      this.blendBone('spine', 0.65, 0.25, 0.35, blend);
      this.blendBone('head', 0.35, -0.2, 0.25, blend);
      this.blendBone('lArm', -1.4, 0.4, -0.8, blend);
      this.blendBone('rArm', -0.9, -0.4, 0.9, blend);
      this.blendBone('lUpLeg', -0.75, 0, 0.4, blend);
      this.blendBone('rUpLeg', -0.45, 0, -0.4, blend);
      return;
    }

    // ---------- On-bike seated sportbike pose + reactive overlays ----------
    // Seat bike contact: lower body sits cleanly on saddle (~0.84m) behind fuel tank.
    this.model.position.set(0, -0.04, 0.30);

    const speedNorm = Math.min(1, inp.speedKmh / 200);
    const tuck = Math.max(inp.throttle * 0.32, speedNorm * 0.38) - inp.brake * 0.28;
    const breathe = Math.sin(this.time * 2.5) * 0.015;
    const isJump = inp.state === 'jump';
    const isLand = inp.state === 'land';
    const isWarn = inp.state === 'warn_flinch';
    const isCheer = inp.state === 'cheer';

    let spinePitch = 0.48 + tuck * 0.32 + breathe - inp.wheeliePitch * 0.45;
    let spineRoll = -inp.leanRad * 0.3;
    let headYaw = -inp.steer * 0.14;
    let headPitch = -0.42 - tuck * 0.18;

    if (isJump) {
      this.model.position.y += 0.11;
      spinePitch = 0.26;
    } else if (isLand) {
      this.model.position.y -= 0.09;
      spinePitch = 0.62;
    } else if (isWarn) {
      headYaw += Math.sin(this.time * 18) * 0.16;
      spinePitch = 0.30;
    }

    this.resetBones(blend * 0.35);
    this.blendBone('hips', 0.05, 0, -inp.leanRad * 0.18, blend);
    this.blendBone('spine', spinePitch * 0.55, inp.steer * 0.06, spineRoll, blend);
    this.blendBone('spine1', spinePitch * 0.45, 0, 0, blend);
    this.blendBone('head', headPitch, headYaw, 0, blend);

    // Legs gripping the tank + MotoGP corner knee-out lean!
    const kneeOutL = inp.leanRad > 0.08 ? Math.min(0.45, inp.leanRad * 1.4) : 0;
    const kneeOutR = inp.leanRad < -0.08 ? Math.min(0.45, -inp.leanRad * 1.4) : 0;
    const legCompress = isLand ? 0.24 : isJump ? -0.22 : 0;
    this.blendBone('lUpLeg', -1.22 - legCompress, 0.22 + kneeOutL, 0.24 + kneeOutL, blend);
    this.blendBone('lLeg', 1.52 + legCompress, 0, 0, blend);
    this.blendBone('lFoot', -0.25, 0, 0, blend);
    this.blendBone('rUpLeg', -1.22 - legCompress, -0.22 - kneeOutR, -0.24 - kneeOutR, blend);
    this.blendBone('rLeg', 1.52 + legCompress, 0, 0, blend);
    this.blendBone('rFoot', -0.25, 0, 0, blend);

    // Right arm grips throttle cleanly; left arm grips bar OR fist-pumps on cheer!
    this.blendBone('rArm', -1.05 - tuck * 0.18, -0.25, 0.36, blend);
    this.blendBone('rForeArm', -0.42, 0, 0.25, blend);
    if (isCheer) {
      const pump = Math.sin(this.time * 14) * 0.28;
      this.blendBone('lArm', -2.35 + pump, 0.18, -0.48, blend);
      this.blendBone('lForeArm', -0.65 - pump * 0.4, 0, -0.3, blend);
      this.blendBone('head', headPitch - 0.15, Math.sin(this.time * 7) * 0.16, 0, blend);
    } else if (isWarn) {
      this.blendBone('lArm', -1.45, 0.3, -0.45, blend);
      this.blendBone('lForeArm', -0.75, 0, -0.15, blend);
    } else {
      this.blendBone('lArm', -1.05 - tuck * 0.18, 0.25, -0.36, blend);
      this.blendBone('lForeArm', -0.42, 0, -0.25, blend);
    }
  }
}
