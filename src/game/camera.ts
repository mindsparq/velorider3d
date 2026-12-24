/**
 * Pure camera-rig math shared by the engine and tests.
 *
 * Design notes (camera analysis):
 * - A level camera puts the horizon near mid-screen, so the road ahead is
 *   compressed into a thin band and upcoming hazards/pickups are hard to read.
 * - Lifting the camera and pitching slightly down moves the horizon up the
 *   screen and exposes more road surface between the rider and the horizon,
 *   which reads as a longer sight line (the "slightly top-down" look).
 * - `elevation` (0..1) blends between a low/level view (0) and a higher,
 *   more top-down view (1). Default 0.6 keeps the bike/cockpit visible while
 *   roughly doubling the visible road length ahead.
 */

export const DEFAULT_CAMERA_ELEVATION = 0.6;

export function clampCameraElevation(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(0, Math.min(1, v))
    : DEFAULT_CAMERA_ELEVATION;
}

export interface CockpitPose {
  /** World-space camera eye height (metres). */
  y: number;
  /** World-space camera forward offset (towards the front of the bike). */
  z: number;
  /** Camera pitch in radians (negative = looking slightly down at the road). */
  pitch: number;
  roll: number;
  /** Local Y offset for the cockpit mesh so bars/dash stay low in frame. */
  cockpitY: number;
}

/**
 * First-person rider camera. Raising elevation lifts the eye line, tilts the
 * view down and lowers the cockpit mesh in frame so distant lanes stay visible.
 */
export function computeCockpitPose(
  elevation: number,
  airY: number,
  wheeliePitch: number,
  leanRad: number,
  leanComfort: number,
  airPitch: number
): CockpitPose {
  const e = clampCameraElevation(elevation);
  return {
    y: 1.38 + 0.34 * e + airY + wheeliePitch * 0.35,
    z: -0.06 * e,
    pitch: wheeliePitch * leanComfort * 0.85 + airPitch - 0.11 * e,
    roll: leanRad * leanComfort,
    cockpitY: -0.095 * e
  };
}

export interface ChaseRig {
  tx: number; ty: number; tz: number;
  lx: number; ly: number; lz: number;
  roll: number;
}

/**
 * Third-person chase camera rig. Higher elevation lifts the camera, pulls it
 * back a touch and looks down more steeply, turning the chase view into a
 * slightly top-down runner view with a longer sight line.
 */
export function computeChaseRig(
  elevation: number,
  speedKmh: number,
  lean: number,
  vx: number,
  wheeliePitch: number,
  airY: number,
  steer: number
): ChaseRig {
  const e = clampCameraElevation(elevation);
  const back = 4.65 + Math.min(0.55, speedKmh / 320) + 0.35 * e;
  const height = 1.92 + Math.min(0.18, speedKmh / 1400) + 0.95 * e;
  return {
    tx: Math.sin(-lean) * 0.78 + vx * 0.1,
    ty: height + wheeliePitch * 0.6 + airY,
    tz: back,
    lx: Math.sin(-lean) * 0.34 + vx * 0.24,
    ly: 1.02 - 0.85 * e + wheeliePitch * 0.9 + airY,
    lz: -6.8 + 0.95 * e,
    roll: lean * 0.36 - steer * 0.02
  };
}

/** Chase-camera downward tilt in degrees (positive = looking down at the road). */
export function chaseTiltDeg(rig: ChaseRig): number {
  return (Math.atan2(rig.ty - rig.ly, rig.tz - rig.lz) * 180) / Math.PI;
}

// ---------------------------------------------------------------------------
// Bike-mounted blaster cannon muzzles (kept in sync with cannons.ts / cockpit.ts)
// ---------------------------------------------------------------------------

/** Cockpit cannon mount in camera-local space (both pods flank the dashboard). */
export const COCKPIT_CANNON_MOUNT = { x: 0.235, y: -0.27, z: -0.76 } as const;
/** Motorcycle model cannon mount in bike-local space (rear-contact origin). */
export const BIKE_CANNON_MOUNT = { x: 0.31, y: 0.87, forward: 0.62 } as const;
/** Distance from the mount pivot to the muzzle tip along the barrel (-Z / forward). */
export const CANNON_LENGTH = 0.5;
export const MAX_CANNON_AIM_YAW = 0.42;

export function clampAimYaw(rad: number): number {
  if (!Number.isFinite(rad)) return 0;
  return Math.max(-MAX_CANNON_AIM_YAW, Math.min(MAX_CANNON_AIM_YAW, rad));
}

/** Yaw (radians, + = toward +X) that points a side's cannon at a target ahead. */
export function computeAimYaw(side: -1 | 1, targetRelX: number, targetDs: number, firstPerson = true): number {
  const mountX = firstPerson ? COCKPIT_CANNON_MOUNT.x : BIKE_CANNON_MOUNT.x;
  const lateral = targetRelX - side * mountX;
  return clampAimYaw(Math.atan2(lateral, Math.max(1.8, targetDs)));
}

export interface MuzzlePoint {
  /** Forward distance from the rider (metres) at which the barrel tip sits. */
  ds: number;
  /** Lateral offset relative to the rider (metres, + = right). */
  x: number;
  /** World height of the barrel tip (metres). */
  y: number;
}

/**
 * World-space muzzle tip of the left (`side = -1`) or right (`side = +1`)
 * blaster cannon, returned in the road-action coordinate convention
 * (forward distance `ds`, lateral offset from the rider `x`, height `y`).
 * Tracers are launched from this exact point so every shot visibly leaves the
 * gun barrel in both cockpit and chase/cinematic cameras.
 */
export function computeRiderMuzzle(params: {
  firstPerson: boolean;
  side: -1 | 1;
  camY: number;
  camZ: number;
  pitch: number;
  airY: number;
  /** Cockpit mesh vertical offset (`CockpitPose.cockpitY`) applied to the mount. */
  cockpitY?: number;
  aimYaw?: number;
}): MuzzlePoint {
  const yaw = clampAimYaw(params.aimYaw ?? 0);
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  if (params.firstPerson) {
    const lx = params.side * COCKPIT_CANNON_MOUNT.x + sinY * CANNON_LENGTH;
    const ly = COCKPIT_CANNON_MOUNT.y + (params.cockpitY ?? 0);
    const lz = COCKPIT_CANNON_MOUNT.z - cosY * CANNON_LENGTH;
    // Camera pitch is a rotation about X: world = cam + R_x(pitch) * local.
    const wy = params.camY + ly * Math.cos(params.pitch) - lz * Math.sin(params.pitch);
    const wz = params.camZ + ly * Math.sin(params.pitch) + lz * Math.cos(params.pitch);
    return { ds: -wz, x: lx, y: wy };
  }
  return {
    ds: BIKE_CANNON_MOUNT.forward + cosY * CANNON_LENGTH,
    x: params.side * BIKE_CANNON_MOUNT.x + sinY * CANNON_LENGTH,
    y: params.airY + BIKE_CANNON_MOUNT.y
  };
}
