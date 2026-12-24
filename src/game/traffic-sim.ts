import type { TrafficDir } from '../core/types';
import { LANE_CENTERS } from './road-math';
import { VEHICLE_ARCHETYPES, type TrafficSimCar, type VehicleArchetype } from './physics';

export class SeededRng {
  private s: number;
  constructor(seed = 20261223) {
    this.s = seed >>> 0 || 1;
  }
  public next(): number {
    // Mulberry32 deterministic PRNG
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  public range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
}

const TOTAL_WEIGHT = VEHICLE_ARCHETYPES.reduce((acc, a) => acc + a.weight, 0);

function pickArchetype(rng: SeededRng, lane: number, direction: 1 | -1): VehicleArchetype {
  // Oncoming lanes mirror right/left rules so buses stay out of center divider
  const normalizedLane = direction === -1 ? 3 - lane : lane;
  for (let tries = 0; tries < 6; tries++) {
    let r = rng.next() * TOTAL_WEIGHT;
    for (const a of VEHICLE_ARCHETYPES) {
      r -= a.weight;
      if (r <= 0) {
        if (a.allowedLanes.includes(normalizedLane)) return a;
        break;
      }
    }
  }
  return VEHICLE_ARCHETYPES[1]; // safe sedan fallback
}

export class TrafficWorld {
  public readonly cars: TrafficSimCar[];
  private rng: SeededRng;
  private nextId = 1;
  private spawnTimer = 0;
  public trafficDir: TrafficDir = 'twoway';
  public drawDistance = 240;
  public maxActive = 32;

  constructor(poolSize = 48, seed = 20261223) {
    this.rng = new SeededRng(seed);
    this.cars = [];
    for (let i = 0; i < poolSize; i++) {
      const arch = VEHICLE_ARCHETYPES[0];
      this.cars.push({
        id: 0,
        active: false,
        archetype: arch,
        x: 0,
        s: -1000,
        speedMs: 0,
        direction: 1,
        lane: 2,
        targetLane: 2,
        blinkTimer: 0,
        laneShiftProgress: 1,
        laneStartX: 0,
        braking: false,
        color: '#cbd5e1',
        overtaken: false
      });
    }
  }

  public reset(trafficDir: TrafficDir, maxActive: number, drawDistance: number, seed = Date.now()): void {
    this.trafficDir = trafficDir;
    this.maxActive = Math.min(this.cars.length, maxActive);
    this.drawDistance = drawDistance;
    this.rng = new SeededRng(seed);
    this.spawnTimer = 0;
    this.nextId = 1;
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].active = false;
    }

    // Seed initial ahead traffic cleanly from 65m to drawDistance
    for (let s = 68; s < drawDistance - 15; s += 28) {
      this.trySpawnAt(s, 0);
    }
  }

  private countActive(): number {
    let n = 0;
    for (let i = 0; i < this.cars.length; i++) if (this.cars[i].active) n++;
    return n;
  }

  private getFreeSlot(): TrafficSimCar | null {
    for (let i = 0; i < this.cars.length; i++) {
      if (!this.cars[i].active) return this.cars[i];
    }
    return null;
  }

  private isLaneOccupiedNear(lane: number, sCenter: number, clearanceM: number): boolean {
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active) continue;
      if (c.lane !== lane && c.targetLane !== lane) continue;
      if (Math.abs(c.s - sCenter) < clearanceM + c.archetype.length * 0.5) return true;
    }
    return false;
  }

  /**
   * Solvable-Corridor Invariant:
   * Never allow all 4 lanes to be occupied inside the same 24m longitudinal slice.
   */
  public countBlockedLanesInWindow(sCenter: number, windowHalfM = 12): number {
    let mask = 0;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active) continue;
      if (Math.abs(c.s - sCenter) <= windowHalfM + c.archetype.length * 0.5) {
        mask |= 1 << c.lane;
        mask |= 1 << c.targetLane;
      }
    }
    let count = 0;
    for (let l = 0; l < 4; l++) if (mask & (1 << l)) count++;
    return count;
  }

  public trySpawnAt(sSpawn: number, playerS: number): boolean {
    if (this.countActive() >= this.maxActive) return false;
    const slot = this.getFreeSlot();
    if (!slot) return false;

    // Guarantee at least 1 lane always remains open (max 2 blocked lanes at spawn for extra headroom)
    if (this.countBlockedLanesInWindow(sSpawn, 22) >= 2) return false;

    const startLaneOffset = Math.floor(this.rng.next() * 4);
    for (let k = 0; k < 4; k++) {
      const lane = (startLaneOffset + k) % 4;
      const direction: 1 | -1 = this.trafficDir === 'twoway' && lane <= 1 ? -1 : 1;
      const arch = pickArchetype(this.rng, lane, direction);
      const minGap = Math.max(18, arch.length * 1.9 + 10);
      if (this.isLaneOccupiedNear(lane, sSpawn, minGap)) continue;

      // Predict future 2-way convergence over the next 2.5s so oncoming + forward never form a 4-lane wall
      const rel = sSpawn - playerS;
      if (rel < 45 && rel > -20) continue;
      const kmh = this.rng.range(arch.minKmh, arch.maxKmh);
      const candSpeedMs = (kmh / 3.6) * direction;
      let wouldWall = false;
      for (let t = 0.5; t <= 6.0; t += 0.5) {
        const sFuture = sSpawn + candSpeedMs * t;
        let mask = 1 << lane;
        for (let i = 0; i < this.cars.length; i++) {
          const o = this.cars[i];
          if (!o.active) continue;
          const osFuture = o.s + o.speedMs * t;
          if (Math.abs(osFuture - sFuture) <= 14 + Math.max(arch.length, o.archetype.length) * 0.5) {
            mask |= 1 << o.lane;
            mask |= 1 << o.targetLane;
          }
        }
        let cnt = 0;
        for (let l = 0; l < 4; l++) if (mask & (1 << l)) cnt++;
        if (cnt >= 4) {
          wouldWall = true;
          break;
        }
      }
      if (wouldWall) continue;

      slot.id = this.nextId++;
      slot.active = true;
      slot.archetype = arch;
      slot.lane = lane;
      slot.targetLane = lane;
      slot.x = LANE_CENTERS[lane];
      slot.laneStartX = slot.x;
      slot.s = sSpawn;
      slot.direction = direction;
      slot.speedMs = candSpeedMs;
      slot.blinkTimer = 0;
      slot.laneShiftProgress = 1;
      slot.braking = false;
      slot.color = arch.palette[Math.floor(this.rng.next() * arch.palette.length)];
      slot.overtaken = false;
      return true;
    }
    return false;
  }

  public triggerHorn(playerS: number, playerX: number): void {
    // 45m forward cone clears slower same-direction non-bus vehicles
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active || c.direction !== 1 || c.archetype.id === 'bus') continue;
      if (c.blinkTimer > 0 || c.laneShiftProgress < 1) continue;
      const ds = c.s - playerS;
      if (ds > 5 && ds <= 45 && Math.abs(c.x - playerX) <= 2.4) {
        const minLane = this.trafficDir === 'twoway' ? 2 : 0;
        const candidates = [c.lane + 1, c.lane - 1].filter(l => l >= minLane && l <= 3);
        for (const nextLane of candidates) {
          if (!this.isLaneOccupiedNear(nextLane, c.s, 12) && this.countBlockedLanesInWindow(c.s, 12) < 3) {
            c.targetLane = nextLane;
            c.blinkTimer = 0.45; // prompt yield after horn
            c.laneShiftProgress = 0;
            c.laneStartX = c.x;
            break;
          }
        }
      }
    }
  }

  public step(dt: number, playerS: number, playerSpeedMs: number, difficulty = 1.0): void {
    const spawnInterval = Math.max(0.24, 0.62 / Math.max(0.6, difficulty) - Math.min(0.18, playerSpeedMs * 0.0022));
    this.spawnTimer += dt;
    if (this.spawnTimer >= spawnInterval) {
      this.spawnTimer = 0;
      const sSpawn = playerS + this.drawDistance + this.rng.range(-10, 22);
      this.trySpawnAt(sSpawn, playerS);
    }

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active) continue;

      // Move vehicle longitudinally
      c.s += c.speedMs * dt;
      c.braking = false;

      // Despawn behind player or way ahead
      const rel = c.s - playerS;
      if (rel < -35 || rel > this.drawDistance + 80) {
        c.active = false;
        continue;
      }

      // Simple safe following headway (avoid cars overlapping each other)
      for (let j = 0; j < this.cars.length; j++) {
        if (i === j) continue;
        const other = this.cars[j];
        if (!other.active || other.direction !== c.direction) continue;
        if (other.lane !== c.lane && other.targetLane !== c.lane) continue;
        const gap = (other.s - c.s) * c.direction - (c.archetype.length + other.archetype.length) * 0.5;
        if (gap > 0 && gap < 11) {
          const targetSpd = Math.abs(other.speedMs) * 0.94;
          if (Math.abs(c.speedMs) > targetSpd) {
            c.speedMs = Math.sign(c.speedMs) * Math.max(10, Math.abs(c.speedMs) - 9 * dt);
            c.braking = true;
          }
        }
      }

      // Dynamic anti-wall guard: if 4 lanes ever converge inside the same 24m slice,
      // gently slow the rear-most forward car to open an escape gap smoothly.
      if (c.direction === 1 && rel > 10 && rel < 190) {
        if (this.countBlockedLanesInWindow(c.s, 13) >= 4) {
          c.speedMs = Math.max(9, c.speedMs - 18 * dt);
          c.braking = true;
          c.s -= 4.0 * dt;
        }
      }

      // Occasional voluntary lane change with 1.1s blinker telegraph
      if (c.direction === 1 && c.archetype.id !== 'bus' && c.archetype.id !== 'truck' && c.laneShiftProgress >= 1 && c.blinkTimer <= 0) {
        if (rel > 45 && rel < 150 && this.rng.next() < 0.0025) {
          const minLane = this.trafficDir === 'twoway' ? 2 : 0;
          const dir = this.rng.next() < 0.5 ? -1 : 1;
          const nextLane = c.lane + dir;
          if (nextLane >= minLane && nextLane <= 3 && !this.isLaneOccupiedNear(nextLane, c.s, 14) && this.countBlockedLanesInWindow(c.s, 13) < 2) {
            c.targetLane = nextLane;
            c.blinkTimer = 1.1; // mandatory telegraph!
            c.laneShiftProgress = 0;
            c.laneStartX = c.x;
          }
        }
      }

      // Animate blinker -> lateral shift
      if (c.blinkTimer > 0) {
        c.blinkTimer = Math.max(0, c.blinkTimer - dt);
      } else if (c.laneShiftProgress < 1) {
        c.laneShiftProgress = Math.min(1, c.laneShiftProgress + dt / 1.55);
        const t = c.laneShiftProgress;
        const smooth = t * t * (3 - 2 * t);
        c.x = c.laneStartX + (LANE_CENTERS[c.targetLane] - c.laneStartX) * smooth;
        if (c.laneShiftProgress >= 1) {
          c.lane = c.targetLane;
        }
      }
    }

    // Final invariant sweep: guarantee zero 4-lane walls exist between +18m and +185m
    // by despawning the furthest-out offending vehicle before it ever enters sightline.
    for (let d = 20; d <= 180; d += 8) {
      const sWin = playerS + d;
      if (this.countBlockedLanesInWindow(sWin, 12) >= 4) {
        for (let i = 0; i < this.cars.length; i++) {
          const c = this.cars[i];
          if (!c.active) continue;
          if (Math.abs(c.s - sWin) <= 12 + c.archetype.length * 0.5 && c.s - playerS > 110) {
            c.active = false;
            if (this.countBlockedLanesInWindow(sWin, 12) < 4) break;
          }
        }
        // Fallback if wall converged inside 110m: place nearest forward lane car cleanly behind slice
        if (this.countBlockedLanesInWindow(sWin, 12) >= 4) {
          for (let i = 0; i < this.cars.length; i++) {
            const c = this.cars[i];
            if (c.active && c.direction === 1 && Math.abs(c.s - sWin) <= 12 + c.archetype.length * 0.5) {
              c.s = sWin - (16 + c.archetype.length * 0.5);
              c.braking = true;
              break;
            }
          }
        }
      }
    }
  }
}
