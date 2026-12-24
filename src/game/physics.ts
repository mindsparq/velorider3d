import type { StatTriple, TrafficDir, WeatherId } from '../core/types';
import { LANE_CENTERS, ROAD_HALF_WIDTH } from './road-math';

export type VehicleArchetypeId = 'compact' | 'sedan' | 'coupe' | 'suv' | 'pickup' | 'truck' | 'bus';

export interface VehicleArchetype {
  id: VehicleArchetypeId;
  width: number;
  length: number;
  height: number;
  minKmh: number;
  maxKmh: number;
  allowedLanes: readonly number[];
  palette: readonly string[];
  weight: number;
}

export const VEHICLE_ARCHETYPES: readonly VehicleArchetype[] = [
  { id: 'compact', width: 1.72, length: 3.85, height: 1.45, minKmh: 62, maxKmh: 92, allowedLanes: [0, 1, 2, 3], palette: ['#e2e8f0', '#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#64748b'], weight: 22 },
  { id: 'sedan',   width: 1.82, length: 4.50, height: 1.45, minKmh: 70, maxKmh: 108, allowedLanes: [0, 1, 2, 3], palette: ['#cbd5e1', '#1e293b', '#dc2626', '#2563eb', '#94a3b8', '#f8fafc'], weight: 28 },
  { id: 'coupe',   width: 1.88, length: 4.45, height: 1.28, minKmh: 95, maxKmh: 138, allowedLanes: [0, 1, 2], palette: ['#f43f5e', '#facc15', '#0ea5e9', '#f97316', '#f8fafc'], weight: 14 },
  { id: 'suv',     width: 1.98, length: 4.85, height: 1.82, minKmh: 68, maxKmh: 102, allowedLanes: [0, 1, 2, 3], palette: ['#334155', '#f1f5f9', '#475569', '#0f766e', '#7c2d12'], weight: 16 },
  { id: 'pickup',  width: 2.02, length: 5.20, height: 1.86, minKmh: 62, maxKmh: 95, allowedLanes: [1, 2, 3], palette: ['#b45309', '#1d4ed8', '#64748b', '#e2e8f0', '#991b1b'], weight: 10 },
  { id: 'truck',   width: 2.38, length: 7.60, height: 3.15, minKmh: 52, maxKmh: 74, allowedLanes: [3], palette: ['#e2e8f0', '#cbd5e1', '#fef3c7', '#dbeafe'], weight: 6 },
  { id: 'bus',     width: 2.48, length: 11.40, height: 3.30, minKmh: 56, maxKmh: 78, allowedLanes: [3], palette: ['#f59e0b', '#0284c7', '#16a34a', '#e11d48'], weight: 4 }
];

export const BIKE_HALF_WIDTH = 0.32;
export const BIKE_HALF_LENGTH = 1.02;
export const CLOSE_OVERTAKE_MIN_KMH = 100;
export const HIGH_SPEED_OVERTAKE_KMH = 150;
export const CLOSE_OVERTAKE_GAP_M = 0.90;
export const SCRAPE_OVERLAP_THRESHOLD_M = 0.18;
export const FATAL_DELTA_V_MS = 28 / 3.6;

export interface InputState {
  throttle: number; // 0..1
  brake: number;    // 0..1
  steer: number;    // -1..1 (left negative, right positive)
  wheelie: boolean;
  horn: boolean;
  highBeam: boolean;
}

export interface TrafficSimCar {
  id: number;
  active: boolean;
  archetype: VehicleArchetype;
  x: number;
  s: number; // forward position along highway in meters
  speedMs: number; // signed: +forward, -oncoming
  direction: 1 | -1;
  lane: number;
  targetLane: number;
  blinkTimer: number; // >0 while telegraphing lane change (1.1s)
  laneShiftProgress: number; // 0..1
  laneStartX: number;
  braking: boolean;
  color: string;
  overtaken: boolean;
}

export interface PhysicsState {
  s: number; // forward distance (m)
  x: number; // lateral position [-7.2, 7.2]
  speedMs: number;
  vx: number;
  leanRad: number;
  gear: number; // 1..6
  rpmNorm: number; // 0.25..1.0
  shiftDipTimer: number;
  wheeliePitch: number;
  wheelieActive: boolean;
  wheelieTimer: number;
  wheelieWobble: number;
  inWrongWay: boolean;
  inSlipstream: boolean;
  slipstreamTimer: number;
  draftSnapReadyTimer: number;
  combo: number;
  comboTimer: number;
  scrapeCooldown: number;
  guardrailCooldown: number;
  hornCooldown: number;
  crashed: boolean;
}

export interface PhysicsEvents {
  gearShifted: boolean;
  overtakes: Array<{ carId: number; side: -1 | 1; highSpeed: boolean; draftSnap: boolean; wrongWay: boolean; combo: number }>;
  scraped: boolean;
  scrapeSide: -1 | 1;
  crashed: boolean;
  guardrailHit: boolean;
  hornFired: boolean;
}

const GEAR_THRESHOLDS = [0.18, 0.34, 0.50, 0.67, 0.84, 1.0];

export function weatherGripFactor(weather: WeatherId): number {
  if (weather === 'rain') return 0.88;
  if (weather === 'snow') return 0.82;
  return 1.0;
}

export function createInitialPhysics(): PhysicsState {
  return {
    s: 0,
    x: LANE_CENTERS[2],
    speedMs: 0,
    vx: 0,
    leanRad: 0,
    gear: 1,
    rpmNorm: 0.25,
    shiftDipTimer: 0,
    wheeliePitch: 0,
    wheelieActive: false,
    wheelieTimer: 0,
    wheelieWobble: 0,
    inWrongWay: false,
    inSlipstream: false,
    slipstreamTimer: 0,
    draftSnapReadyTimer: 0,
    combo: 0,
    comboTimer: 0,
    scrapeCooldown: 0,
    guardrailCooldown: 0,
    hornCooldown: 0,
    crashed: false
  };
}

export function computeTopSpeedMs(stats: StatTriple): number {
  return (130 + 2.05 * stats.power) / 3.6;
}

export function stepPhysics(
  state: PhysicsState,
  input: InputState,
  stats: StatTriple,
  weather: WeatherId,
  trafficDir: TrafficDir,
  freeride: boolean,
  cars: readonly TrafficSimCar[],
  dt: number,
  events: PhysicsEvents,
  airborne = false,
  boost = 0
): void {
  events.gearShifted = false;
  events.overtakes.length = 0;
  events.scraped = false;
  events.crashed = false;
  events.guardrailHit = false;
  events.hornFired = false;

  if (state.crashed) return;

  const mu = weatherGripFactor(weather);
  const vMax = computeTopSpeedMs(stats);
  const aPeak = 4.2 + 0.088 * stats.power;
  const aBrake = (10.5 + 0.16 * stats.braking) * mu;

  // Cooldowns
  state.scrapeCooldown = Math.max(0, state.scrapeCooldown - dt);
  state.guardrailCooldown = Math.max(0, state.guardrailCooldown - dt);
  state.hornCooldown = Math.max(0, state.hornCooldown - dt);
  state.shiftDipTimer = Math.max(0, state.shiftDipTimer - dt);
  state.draftSnapReadyTimer = Math.max(0, state.draftSnapReadyTimer - dt);

  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) state.combo = 0;
  }

  if (input.horn && state.hornCooldown === 0) {
    state.hornCooldown = 2.0;
    events.hornFired = true;
  }

  // Wheelie state machine (>= 60 km/h)
  const canWheelie = state.speedMs >= 60 / 3.6;
  const wantWheelie = input.wheelie && canWheelie && input.brake < 0.25;
  state.wheelieActive = wantWheelie;
  if (wantWheelie) {
    state.wheelieTimer += dt;
    const wobble = state.wheelieTimer > 7 ? Math.sin(state.wheelieTimer * 9) * 0.045 : 0;
    state.wheelieWobble = wobble;
    const targetPitch = 0.26 + wobble;
    state.wheeliePitch += (targetPitch - state.wheeliePitch) * Math.min(1, dt * 4.8);
  } else {
    state.wheelieTimer = 0;
    state.wheelieWobble = 0;
    state.wheeliePitch += (0 - state.wheeliePitch) * Math.min(1, dt * 8.0);
  }

  // Slipstream wake detection (8..26m ahead, same direction, |dx| <= 1.2m)
  let inWake = false;
  if (state.speedMs >= 75 / 3.6) {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c.active || c.direction !== 1) continue;
      const ds = c.s - state.s;
      if (ds >= 8 && ds <= 26 && Math.abs(c.x - state.x) <= 1.2) {
        inWake = true;
        break;
      }
    }
  }
  if (inWake) {
    state.slipstreamTimer += dt;
    if (state.slipstreamTimer >= 0.65) {
      state.inSlipstream = true;
      state.draftSnapReadyTimer = 2.2;
    }
  } else {
    state.inSlipstream = false;
    state.slipstreamTimer = Math.max(0, state.slipstreamTimer - dt * 2);
  }

  // Torque, gear & longitudinal update
  const normSpeed = Math.min(1, state.speedMs / Math.max(1, vMax));
  let targetGear = 1;
  for (let g = 0; g < GEAR_THRESHOLDS.length; g++) {
    if (normSpeed <= GEAR_THRESHOLDS[g]) {
      targetGear = g + 1;
      break;
    }
    targetGear = 6;
  }
  if (targetGear > state.gear) {
    state.gear = targetGear;
    state.shiftDipTimer = 0.085;
    events.gearShifted = true;
  } else if (targetGear < state.gear) {
    state.gear = targetGear;
  }

  const gMin = state.gear === 1 ? 0 : GEAR_THRESHOLDS[state.gear - 2];
  const gMax = GEAR_THRESHOLDS[state.gear - 1];
  const gearFrac = (normSpeed - gMin) / Math.max(0.08, gMax - gMin);
  state.rpmNorm = Math.max(0.25, Math.min(1.0, 0.25 + 0.75 * gearFrac));

  const torqueMult = 0.62 + 0.52 * Math.sin(Math.PI * Math.pow(state.rpmNorm, 0.85));
  const shiftMult = state.shiftDipTimer > 0 ? 0.35 : 1.0;
  const wheelieBoost = state.wheelieActive ? 1.06 : 1.0;
  const draftBoost = state.inSlipstream ? 1.12 : 1.0;
  const nitroBoost = Math.max(0, Math.min(1, boost));
  const drag = 0.00048 * state.speedMs * state.speedMs + 0.35;

  const accel =
    input.throttle * aPeak * torqueMult * shiftMult * wheelieBoost * draftBoost * (1 + nitroBoost * 0.85) +
    nitroBoost * 2.4 -
    input.brake * aBrake -
    drag;

  const maxAllowedSpeed = vMax * (state.wheelieActive ? 1.04 : state.inSlipstream ? 1.06 : 1.0) * (1 + nitroBoost * 0.16);
  state.speedMs = Math.max(0, Math.min(maxAllowedSpeed, state.speedMs + accel * dt));
  state.s += state.speedMs * dt;

  // Lateral steering & banking angle
  const speedSteerFactor = 0.75 + 0.25 * Math.min(1, state.speedMs / 25);
  const wheelieSteerMult = state.wheelieActive ? 0.68 : 1.0;
  const vXMax = (4.8 + 0.065 * stats.handling) * mu * speedSteerFactor * wheelieSteerMult;
  const targetVx = Math.max(-1, Math.min(1, input.steer)) * vXMax;
  state.vx += (targetVx - state.vx) * Math.min(1, dt * 11.5);
  state.x += state.vx * dt;

  const maxX = ROAD_HALF_WIDTH - 0.55;
  if (state.x < -maxX || state.x > maxX) {
    state.x = Math.max(-maxX, Math.min(maxX, state.x));
    state.vx *= -0.15;
    if (state.guardrailCooldown === 0 && state.speedMs > 12) {
      state.guardrailCooldown = 0.45;
      state.speedMs *= 0.90;
      events.guardrailHit = true;
    }
  }

  const targetLean = -Math.max(-1, Math.min(1, input.steer)) * (0.18 + 0.28 * Math.min(1, state.speedMs / 45));
  state.leanRad += (targetLean - state.leanRad) * Math.min(1, dt * 9.0);

  // Wrong-way lane state
  const speedKmh = state.speedMs * 3.6;
  state.inWrongWay = trafficDir === 'twoway' && state.x < -0.1 && speedKmh >= 80;

  // Traffic collision & close-overtake evaluation (skipped mid-jump while airborne)
  if (!airborne) for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (!c.active) continue;

    const halfW = BIKE_HALF_WIDTH + c.archetype.width * 0.5;
    const halfL = BIKE_HALF_LENGTH + c.archetype.length * 0.5;
    const ds = c.s - state.s;
    const dx = c.x - state.x;
    const absDx = Math.abs(dx);

    // Longitudinal overlap check (collision / scrape)
    if (Math.abs(ds) < halfL) {
      const overlapX = halfW - absDx;
      if (overlapX > 0) {
        const deltaV = Math.abs(state.speedMs - c.speedMs);
        const side: -1 | 1 = dx >= 0 ? -1 : 1; // push bike away from car
        const isFrontalHit = Math.abs(ds) > halfL * 0.58;

        if (!freeride && (overlapX >= SCRAPE_OVERLAP_THRESHOLD_M || (isFrontalHit && deltaV >= FATAL_DELTA_V_MS))) {
          state.crashed = true;
          events.crashed = true;
          return;
        }

        // Glancing Side-Scrape (or safe bounce in Free Ride)
        if (state.scrapeCooldown === 0) {
          state.scrapeCooldown = 0.5;
          state.x = Math.max(-maxX, Math.min(maxX, state.x + side * 0.42));
          state.vx = side * 3.5;
          state.speedMs *= freeride ? 0.88 : 0.82;
          state.combo = 0;
          state.comboTimer = 0;
          events.scraped = true;
          events.scrapeSide = side;
        }
        continue;
      }
    }

    // Close Overtake trigger (>100 km/h when passing past vehicle's front/rear seam)
    if (!c.overtaken && ds < -0.25 && ds > -(c.archetype.length + 10)) {
      c.overtaken = true;
      const gapX = absDx - halfW;
      if (speedKmh >= CLOSE_OVERTAKE_MIN_KMH && gapX >= 0 && gapX <= CLOSE_OVERTAKE_GAP_M) {
        state.combo = Math.min(10, state.combo + 1);
        state.comboTimer = 3.0;
        const draftSnap = state.draftSnapReadyTimer > 0 && c.direction === 1;
        if (draftSnap) state.draftSnapReadyTimer = 0;
        events.overtakes.push({
          carId: c.id,
          side: dx >= 0 ? -1 : 1,
          highSpeed: speedKmh >= HIGH_SPEED_OVERTAKE_KMH,
          draftSnap,
          wrongWay: trafficDir === 'twoway' && c.direction === -1,
          combo: state.combo
        });
      }
    }
  }
}
