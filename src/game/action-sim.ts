import type { BiomeId } from '../core/types';
import { LANE_CENTERS, ROAD_HALF_WIDTH } from './road-math';
import { SeededRng } from './traffic-sim';

/**
 * Road Riot Evolution — pure deterministic action layer.
 *
 * Runs alongside the physics & traffic simulation and owns everything that is
 * NOT normal traffic:
 *   - collectibles (coins, nitro cell, shield cell, repair kit)
 *   - road hazards / obstacles (cones, debris, barricades)
 *   - jump ramps + airborne state (mapped to the player rig / camera by engine)
 *   - marked pedestrian crosswalks (avoidance-only, NEVER a combat target)
 *   - fictional hostile "Riot Drones" — the ONLY valid energy-blaster targets
 *   - rider vitals: health, shield, nitro, blaster energy
 *
 * No THREE.js / DOM dependencies so it can be unit-tested under Node.
 */

export type ActionEntityKind =
  | 'coin'
  | 'nitro'
  | 'shield'
  | 'repair'
  | 'cone'
  | 'barricade'
  | 'debris'
  | 'ramp'
  | 'drone'
  | 'pedestrian'
  | 'crosswalk';

export type PowerupKind = 'nitro' | 'shield' | 'repair';
export type DroneVariant = 'scout' | 'gunship' | 'mortar';

export interface DroneSpec {
  variant: DroneVariant;
  /** Lock-on / HUD display name. */
  name: string;
  hp: number;
  /** Flat damage reduction per hit (a hit always deals at least 1). */
  armor: number;
  /** Energy-deflector charges that absorb whole hits before HP is touched. */
  shieldCharges: number;
  damage: number;
  /** Visible loading / charge-up time (seconds) before a shot. */
  chargeSec: number;
  /** Visible reload time after each shot before charging starts again. */
  reloadSec: number;
  minRangeM: number;
  maxRangeM: number;
  score: number;
  /** Visual muzzle offset in drone-local space (+Z faces the rider). */
  muzzleY: number;
  muzzleZ: number;
}

export interface ActionEntity {
  id: number;
  kind: ActionEntityKind;
  active: boolean;
  s: number;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  radius: number;
  speedMs: number;
  phase: number;
  hp: number;
  maxHp: number;
  variant: DroneVariant;
  shieldCharges: number;
  shieldMax: number;
  hitFlash: number;
  chargeTimer: number;
  vx: number;
  used: boolean;
  done: boolean;
}

export interface ActionState {
  health: number;
  maxHealth: number;
  shield: number;
  nitro: number;
  blaster: number;
  nitroActive: boolean;
  fireCooldown: number;
  rechargeDelay: number;
  invuln: number;
  rampCooldown: number;
  airborne: boolean;
  airY: number;
  airVy: number;
  airTime: number;
  lastAirTimeSec: number;
  damageFlash: number;
  hitMarker: number;
  pedAlertTimer: number;
  // Lock telemetry (HUD reticle)
  lockId: number;
  lockActive: boolean;
  lockDs: number;
  lockDx: number;
  lockY: number;
  lockName: string;
  // Enemy load/reload + defense telemetry shown on the lock reticle
  lockVariant: DroneVariant | '';
  lockPhase: DronePhase | '';
  lockCharge: number;
  lockReload: number;
  lockShield: number;
  lockHpPct: number;
}

export interface ActionInput {
  fire: boolean;
  nitro: boolean;
  jump?: boolean;
}

export interface ActionShotEvent {
  targetId: number;
  hit: boolean;
  tx: number; // world lane offset x
  ty: number;
  ds: number; // relative forward distance at shot time
}

export interface ActionKillEvent {
  id: number;
  x: number;
  y: number;
  ds: number;
  score: number;
  variant: DroneVariant;
}

export interface ActionDeflectEvent {
  id: number;
  x: number;
  y: number;
  ds: number;
  variant: DroneVariant;
}

export interface ActionObstacleHit {
  kind: ActionEntityKind;
  side: -1 | 1;
  x: number;
  ds: number;
}

export interface ActionEvents {
  coinPickups: number;
  coinScore: number;
  powerups: PowerupKind[];
  dronesHit: number;
  dronesKilled: ActionKillEvent[];
  shotsFired: ActionShotEvent[];
  shotsDry: boolean;
  obstacleHits: ActionObstacleHit[];
  pedestrianHit: boolean;
  nearMissPed: number;
  droneZaps: Array<{ side: -1 | 1; damage: number; x: number; y: number; s: number; variant: DroneVariant }>;
  droneDeflects: ActionDeflectEvent[];
  shieldBreak: boolean;
  jumpStarted: boolean;
  jumpLanded: boolean;
  airTimeSec: number;
  pedestrianAlert: boolean;
  wrecked: boolean;
}

export const ACTION_CONFIG = {
  poolSize: 300,
  maxHealth: 100,
  blasterCost: 10,
  blasterRegenPerSec: 17,
  blasterRechargeDelay: 0.55,
  fireCooldownSec: 0.2,
  nitroDrainPerSec: 26,
  nitroRegenPerSec: 2.4,
  droneHp: 2,
  droneDamage: 10,
  droneRangeM: 115,
  droneMinRangeM: 4,
  coinScore: 25,
  droneScore: 250,
  airScorePerSec: 120,
  pickupRadiusM: 1.35
} as const;

/**
 * Enemy "artillery" archetypes. Each variant has a visibly different design,
 * firing style (single pulse / twin heavy salvo / lobbed mortar shell) and
 * defense style (light frame / heavy armour plates / energy deflector), plus
 * its own load + reload timing so the charging sequence reads on screen.
 */
export const DRONE_SPECS: Record<DroneVariant, DroneSpec> = {
  scout: {
    variant: 'scout', name: 'RIOT SCOUT', hp: 2, armor: 0, shieldCharges: 0,
    damage: 10, chargeSec: 0.9, reloadSec: 1.0, minRangeM: -3, maxRangeM: 24,
    score: 250, muzzleY: -0.13, muzzleZ: 0.62
  },
  gunship: {
    variant: 'gunship', name: 'HEAVY GUNSHIP', hp: 4, armor: 1, shieldCharges: 0,
    damage: 16, chargeSec: 1.5, reloadSec: 1.9, minRangeM: -3, maxRangeM: 21,
    score: 400, muzzleY: -0.18, muzzleZ: 0.88
  },
  mortar: {
    variant: 'mortar', name: 'MORTAR DRONE', hp: 2, armor: 0, shieldCharges: 1,
    damage: 14, chargeSec: 1.25, reloadSec: 2.0, minRangeM: 0, maxRangeM: 32,
    score: 320, muzzleY: 0.43, muzzleZ: 0.5
  }
};

export type DronePhase = 'reload' | 'charging';

export interface DronePhaseInfo {
  phase: DronePhase;
  /** 0..1 loading progress while charging (orb grows to 1 just before firing). */
  chargeProgress: number;
  /** 0..1 reload progress while reloading (ring contracts to 1 when loaded). */
  reloadProgress: number;
  /** 0..1 bright muzzle-flash window right after firing. */
  justFired: number;
}

/** Pure phase helper shared by the renderer (load/reload visuals) and tests. */
export function getDronePhase(variant: DroneVariant, chargeTimer: number): DronePhaseInfo {
  const spec = DRONE_SPECS[variant] ?? DRONE_SPECS.scout;
  const t = Math.max(0, chargeTimer);
  if (t > spec.chargeSec) {
    const intoReload = t - spec.chargeSec;
    return {
      phase: 'reload',
      chargeProgress: 0,
      reloadProgress: Math.max(0, Math.min(1, 1 - intoReload / Math.max(0.01, spec.reloadSec))),
      justFired: Math.max(0, Math.min(1, 1 - intoReload / 0.14))
    };
  }
  return {
    phase: 'charging',
    chargeProgress: Math.max(0, Math.min(1, 1 - t / Math.max(0.01, spec.chargeSec))),
    reloadProgress: 1,
    justFired: 0
  };
}

export interface DroneDamageResult {
  /** True when an energy deflector absorbed the hit (no HP lost). */
  absorbed: boolean;
  damage: number;
  killed: boolean;
}

/** Apply one hit using the drone variant's defense style (deflector or armour). */
export function damageDrone(e: ActionEntity, rawAmount: number): DroneDamageResult {
  const spec = DRONE_SPECS[e.variant] ?? DRONE_SPECS.scout;
  e.hitFlash = 0.28;
  if (e.shieldCharges > 0) {
    e.shieldCharges -= 1;
    return { absorbed: true, damage: 0, killed: false };
  }
  const dmg = Math.max(1, rawAmount - spec.armor);
  e.hp = Math.max(0, e.hp - dmg);
  if (e.hp <= 0) {
    e.done = true;
    return { absorbed: false, damage: dmg, killed: true };
  }
  return { absorbed: false, damage: dmg, killed: false };
}

const COIN_VALUE = { coin: 25, nitro: 40, shield: 45, repair: 30 } as const;
const OBSTACLE_DAMAGE: Record<'cone' | 'barricade' | 'debris', number> = {
  cone: 10,
  debris: 18,
  barricade: 26
};

export function createActionState(): ActionState {
  return {
    health: ACTION_CONFIG.maxHealth,
    maxHealth: ACTION_CONFIG.maxHealth,
    shield: 0,
    nitro: 45,
    blaster: 100,
    nitroActive: false,
    fireCooldown: 0,
    rechargeDelay: 0,
    invuln: 0,
    rampCooldown: 0,
    airborne: false,
    airY: 0,
    airVy: 0,
    airTime: 0,
    lastAirTimeSec: 0,
    damageFlash: 0,
    hitMarker: 0,
    pedAlertTimer: 0,
    lockId: 0,
    lockActive: false,
    lockDs: 0,
    lockDx: 0,
    lockY: 0,
    lockName: '',
    lockVariant: '',
    lockPhase: '',
    lockCharge: 0,
    lockReload: 0,
    lockShield: 0,
    lockHpPct: 0
  };
}

export function createActionEvents(): ActionEvents {
  return {
    coinPickups: 0,
    coinScore: 0,
    powerups: [],
    dronesHit: 0,
    dronesKilled: [],
    shotsFired: [],
    shotsDry: false,
    obstacleHits: [],
    pedestrianHit: false,
    nearMissPed: 0,
    droneZaps: [],
    droneDeflects: [],
    shieldBreak: false,
    jumpStarted: false,
    jumpLanded: false,
    airTimeSec: 0,
    pedestrianAlert: false,
    wrecked: false
  };
}

function resetEvents(ev: ActionEvents): void {
  ev.coinPickups = 0;
  ev.coinScore = 0;
  ev.powerups.length = 0;
  ev.dronesHit = 0;
  ev.dronesKilled.length = 0;
  ev.shotsFired.length = 0;
  ev.shotsDry = false;
  ev.obstacleHits.length = 0;
  ev.pedestrianHit = false;
  ev.nearMissPed = 0;
  ev.droneZaps.length = 0;
  ev.droneDeflects.length = 0;
  ev.shieldBreak = false;
  ev.jumpStarted = false;
  ev.jumpLanded = false;
  ev.airTimeSec = 0;
  ev.pedestrianAlert = false;
  ev.wrecked = false;
}

/**
 * Auto-aim lock. Explicitly restricted to `kind === 'drone'` so pedestrians and
 * normal traffic vehicles can never be acquired as combat targets.
 */
export function pickLockTarget(
  entities: readonly ActionEntity[],
  playerS: number,
  playerX: number
): ActionEntity | null {
  let best: ActionEntity | null = null;
  let bestDs = Infinity;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (!e.active || e.done || e.kind !== 'drone') continue;
    const ds = e.s - playerS;
    if (ds < ACTION_CONFIG.droneMinRangeM || ds > ACTION_CONFIG.droneRangeM) continue;
    if (Math.abs(e.x - playerX) > 2.9 + ds * 0.012) continue;
    if (ds < bestDs) {
      best = e;
      bestDs = ds;
    }
  }
  return best;
}

function applyDamage(state: ActionState, events: ActionEvents, rawAmount: number): void {
  if (rawAmount <= 0) return;
  const hadShield = state.shield > 0;
  const absorbed = Math.min(state.shield, rawAmount * 0.7);
  state.shield = Math.max(0, state.shield - absorbed);
  const rem = rawAmount - absorbed;
  state.health = Math.max(0, state.health - rem);
  state.damageFlash = Math.max(state.damageFlash, Math.min(1, 0.45 + rem / 40));
  if (hadShield && state.shield <= 0) events.shieldBreak = true;
  if (state.health <= 0) events.wrecked = true;
}

export class ActionWorld {
  public readonly entities: ActionEntity[] = [];
  public biome: BiomeId;
  public time = 0;
  public riot = false;
  public lastChunkS = 0;
  public lastCrosswalkS = 0;

  private rng: SeededRng;
  private nextId = 1;
  private nextSpawnS = 100;
  private nextCrosswalkS = 360;
  // Extra straight road reserved after a chunk that drops a power-up so the
  // pickup sits in clean space, never right before the next coin line.
  private extraChunkGap = 0;

  constructor(poolSize = ACTION_CONFIG.poolSize, seed = 20261223, biome: BiomeId = 'highway') {
    this.biome = biome;
    this.rng = new SeededRng(seed);
    for (let i = 0; i < poolSize; i++) {
      this.entities.push({
        id: 0,
        kind: 'coin',
        active: false,
        s: -1000,
        x: 0,
        y: 0,
        baseX: 0,
        baseY: 0,
        radius: 0.4,
        speedMs: 0,
        phase: 0,
        hp: 0,
        maxHp: 0,
        variant: 'scout',
        shieldCharges: 0,
        shieldMax: 0,
        hitFlash: 0,
        chargeTimer: 0,
        vx: 0,
        used: false,
        done: false
      });
    }
  }

  public reset(seed: number, biome: BiomeId, opts: { riot?: boolean } = {}): void {
    this.rng = new SeededRng(seed);
    this.biome = biome;
    this.riot = !!opts.riot;
    this.time = 0;
    this.nextId = 1;
    this.nextSpawnS = 96;
    this.nextCrosswalkS = 340 + this.rng.range(0, 90);
    this.extraChunkGap = 0;
    this.lastChunkS = 0;
    this.lastCrosswalkS = 0;
    for (const e of this.entities) {
      e.active = false;
      e.done = false;
      e.used = false;
      e.id = 0;
    }
  }

  public activeCount(): number {
    let n = 0;
    for (const e of this.entities) if (e.active) n++;
    return n;
  }

  public spawn(
    kind: ActionEntityKind,
    s: number,
    x: number,
    y: number,
    extra: Partial<ActionEntity> = {}
  ): ActionEntity | null {
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.active) continue;
      e.id = this.nextId++;
      e.kind = kind;
      e.active = true;
      e.s = s;
      e.x = x;
      e.y = y;
      e.baseX = x;
      e.baseY = y;
      e.radius = 0.4;
      e.speedMs = 0;
      e.phase = this.rng.next() * Math.PI * 2;
      e.hp = 1;
      e.maxHp = 1;
      e.variant = 'scout';
      e.shieldCharges = 0;
      e.shieldMax = 0;
      e.hitFlash = 0;
      e.chargeTimer = 1.1;
      e.vx = 0;
      e.used = false;
      e.done = false;
      Object.assign(e, extra);
      return e;
    }
    return null;
  }

  private spawnCoins(sStart: number, lane: number, count: number, spacing = 2.8, baseY = 0.9, arc = 0): void {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0;
      const y = baseY + Math.sin(Math.PI * t) * arc;
      this.spawn('coin', sStart + i * spacing, LANE_CENTERS[lane], y);
    }
  }

  private spawnPowerup(s: number, lane: number): boolean {
    const r = this.rng.next();
    const kind: PowerupKind = r < 0.45 ? 'nitro' : r < 0.8 ? 'shield' : 'repair';
    return this.spawn(kind, s, LANE_CENTERS[lane], 1.15, { radius: 0.55 }) !== null;
  }

  private spawnObstacle(s: number, lane: number, kind?: 'cone' | 'barricade' | 'debris'): ActionEntity | null {
    let k = kind;
    if (!k) {
      const r = this.rng.next();
      k = r < 0.45 ? 'cone' : r < 0.75 ? 'debris' : 'barricade';
    }
    const x = LANE_CENTERS[lane] + (k === 'cone' ? this.rng.range(-0.5, 0.5) : 0);
    const ss = s + (k === 'cone' ? this.rng.range(0, 2.2) : 0);
    if (k === 'cone') return this.spawn('cone', ss, x, 0, { radius: 0.38 });
    if (k === 'debris') return this.spawn('debris', ss, x, 0, { radius: 0.62 });
    return this.spawn('barricade', ss, LANE_CENTERS[lane], 0, { radius: 1.0 });
  }

  private spawnDrone(s: number, difficulty = 1, x?: number): ActionEntity | null {
    // Weighted variant roll: harder missions / riot mode field more gunships
    // and mortar drones; early missions see mostly light scouts.
    const r = this.rng.next();
    const hard = Math.max(0, Math.min(1, (difficulty - 0.55) / 1.3 + (this.riot ? 0.24 : 0)));
    const pGunship = 0.10 + hard * 0.34;
    const pMortar = 0.22 + hard * 0.08;
    const variant: DroneVariant = r < pGunship ? 'gunship' : r < pGunship + pMortar ? 'mortar' : 'scout';
    const spec = DRONE_SPECS[variant];

    const px = x ?? LANE_CENTERS[Math.floor(this.rng.next() * 4)] + this.rng.range(-0.55, 0.55);
    const yRange: [number, number] = variant === 'scout' ? [1.65, 2.95] : variant === 'gunship' ? [1.5, 2.05] : [2.85, 3.45];
    const y = this.rng.range(yRange[0], yRange[1]);
    const closingBase: [number, number, number] = variant === 'scout'
      ? [3.2, 1.8, 1.2]
      : variant === 'gunship'
        ? [2.2, 0.9, 0.6]
        : [1.6, 0.9, 0.4];
    const closing = -(closingBase[0] + this.rng.range(0, closingBase[1]) + (this.riot ? closingBase[2] : 0));
    return this.spawn('drone', s, px, y, {
      radius: variant === 'gunship' ? 0.78 : variant === 'mortar' ? 0.62 : 0.55,
      hp: spec.hp,
      maxHp: spec.hp,
      variant,
      shieldCharges: spec.shieldCharges,
      shieldMax: spec.shieldCharges,
      speedMs: closing,
      chargeTimer: spec.chargeSec
    });
  }

  private spawnCrosswalkChunk(s: number): void {
    this.lastCrosswalkS = s;
    this.spawn('crosswalk', s, 0, 0, { radius: 0 });
    const pedCount = 2 + Math.floor(this.rng.next() * (this.riot ? 3 : 2));
    const fromLeftFirst = this.rng.next() < 0.5;
    for (let i = 0; i < pedCount; i++) {
      const fromLeft = i % 2 === 0 ? fromLeftFirst : !fromLeftFirst;
      const startX = fromLeft ? -(ROAD_HALF_WIDTH + 0.55) : ROAD_HALF_WIDTH + 0.55;
      const vx = (fromLeft ? 1 : -1) * this.rng.range(0.95, 1.25);
      const sOff = this.rng.range(-1.4, 1.4);
      const xJitter = fromLeft ? -this.rng.range(0, 1.6) : this.rng.range(0, 1.6);
      this.spawn('pedestrian', s + sOff, startX + xJitter, 0, {
        radius: 0.42,
        vx,
        speedMs: 0,
        phase: this.rng.next() * 6.28
      });
    }
    // Reward line after the crosswalk on an open lane
    const lane = Math.floor(this.rng.next() * 4);
    this.spawnCoins(s + 9, lane, 4, 2.8);
  }

  private chunkGap(difficulty: number): number {
    const base = Math.max(21, 29.5 - difficulty * 3.1) * (this.riot ? 0.88 : 1);
    return Math.max(19, base + this.rng.range(-1.5, 2));
  }

  private crosswalkGap(difficulty: number): number {
    const base = 430 - difficulty * 30 + this.rng.range(-45, 65);
    return Math.max(270, base) / (this.riot ? 1.18 : 1);
  }

  private shuffledLanes(): number[] {
    const lanes = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(this.rng.next() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    return lanes;
  }

  /**
   * Generates one action chunk. Hard invariant: at most 2 lanes are obstructed
   * in any chunk, and only ramps or single hazards share a lane, so there is
   * always at least 2 free lanes through every 20m window.
   */
  private spawnChunk(s: number, difficulty: number): void {
    this.lastChunkS = s;
    const r = this.rng.next();
    const type = r < 0.3 ? 'obstacles' : r < 0.53 ? 'coins' : r < 0.75 ? 'drones' : r < 0.88 ? 'ramp' : 'mixed';
    const lanes = this.shuffledLanes();

    if (type === 'ramp') {
      const lane = lanes[0];
      this.spawn('ramp', s + 3.5, LANE_CENTERS[lane], 0, { radius: 1.35 });
      this.spawnCoins(s + 7.5, lane, 6, 2.5, 1.25, 2.5);
      if (this.rng.next() < 0.7) this.spawnDrone(s + 26 + this.rng.range(0, 8), difficulty);
      return;
    }

    if (type === 'coins') {
      const lineCount = this.rng.next() < 0.4 + difficulty * 0.08 ? 2 : 1;
      for (let i = 0; i < lineCount; i++) {
        this.spawnCoins(s + this.rng.range(0, 2.5), lanes[i], 6, 2.75);
      }
      // Power-ups land after the coin line ends (and in a free lane), followed
      // by a clear straight gap before the next chunk's coins can appear.
      if (this.rng.next() < 0.3 + difficulty * 0.06 && this.spawnPowerup(s + 18.8, lanes[lineCount])) {
        this.extraChunkGap = Math.max(this.extraChunkGap, 5.6);
      }
      if (this.rng.next() < 0.28 + difficulty * 0.07) this.spawnDrone(s + 27 + this.rng.range(0, 10), difficulty);
      return;
    }

    if (type === 'drones') {
      const count = 1 + (this.rng.next() < 0.35 + difficulty * 0.12 ? 1 : 0) + (this.riot && this.rng.next() < 0.45 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        this.spawnDrone(s + 8 + i * this.rng.range(7, 13), difficulty);
      }
      this.spawnCoins(s + 1, lanes[0], 4, 2.8);
      if (this.rng.next() < 0.35) {
        this.spawnObstacle(s + 9, lanes[1], 'cone');
      }
      return;
    }

    // obstacles / mixed: block at most 2 lanes (mixed only 1)
    const blockCount = type === 'mixed' ? 1 : this.rng.next() < 0.36 + difficulty * 0.1 ? 2 : 1;
    for (let i = 0; i < blockCount; i++) {
      this.spawnObstacle(s + this.rng.range(0, 2.5), lanes[i]);
    }
    // coins in an open lane
    this.spawnCoins(s + 0.5, lanes[blockCount], 5 + Math.floor(this.rng.next() * 2), 2.8);
    if ((type === 'mixed' || this.rng.next() < 0.26 + difficulty * 0.04) && this.spawnPowerup(s + 19.5, lanes[blockCount + 1])) {
      this.extraChunkGap = Math.max(this.extraChunkGap, 5.6);
    }
    if (type === 'mixed' || this.rng.next() < 0.3 + difficulty * 0.06) {
      this.spawnDrone(s + 24 + this.rng.range(0, 10), difficulty);
    }
  }

  private ensureSpawns(playerS: number, difficulty: number): void {
    const horizon = playerS + 225;
    let guard = 0;
    while (this.nextSpawnS < horizon && guard++ < 10) {
      const cs = this.nextCrosswalkS;
      if (this.nextSpawnS + 20 >= cs - 10) {
        const pos = Math.max(cs, this.nextSpawnS);
        this.spawnCrosswalkChunk(pos);
        this.nextSpawnS = pos + 34;
        this.nextCrosswalkS = pos + this.crosswalkGap(difficulty);
        continue;
      }
      this.spawnChunk(this.nextSpawnS, difficulty);
      this.nextSpawnS += this.chunkGap(difficulty) + this.extraChunkGap;
      this.extraChunkGap = 0;
    }
  }

  /**
   * Advance the action layer one fixed step.
   * Called AFTER stepPhysics, so `playerS` is the current bike position.
   */
  public step(
    state: ActionState,
    dt: number,
    playerS: number,
    playerX: number,
    speedMs: number,
    input: ActionInput,
    events: ActionEvents,
    difficulty = 1
  ): void {
    resetEvents(events);
    this.time += dt;
    const clampDt = Math.max(0, Math.min(0.05, dt));

    this.ensureSpawns(playerS, difficulty);

    // --- Rider state timers ---
    state.fireCooldown = Math.max(0, state.fireCooldown - clampDt);
    state.rechargeDelay = Math.max(0, state.rechargeDelay - clampDt);
    state.invuln = Math.max(0, state.invuln - clampDt);
    state.rampCooldown = Math.max(0, state.rampCooldown - clampDt);
    state.damageFlash = Math.max(0, state.damageFlash - clampDt * 2.1);
    state.hitMarker = Math.max(0, state.hitMarker - clampDt * 3.6);
    state.pedAlertTimer = Math.max(0, state.pedAlertTimer - clampDt);

    // Blaster recharge
    if (state.rechargeDelay <= 0) {
      state.blaster = Math.min(100, state.blaster + ACTION_CONFIG.blasterRegenPerSec * clampDt);
    }

    // Nitro drain / passive regen
    const wantNitro = input.nitro && state.nitro > 0.5 && speedMs > 4;
    state.nitroActive = wantNitro;
    if (wantNitro) {
      state.nitro = Math.max(0, state.nitro - ACTION_CONFIG.nitroDrainPerSec * clampDt);
    } else {
      state.nitro = Math.min(100, state.nitro + ACTION_CONFIG.nitroRegenPerSec * clampDt);
    }

    // --- Manual jump (hop over hazards / gap) ---
    if (input.jump && !state.airborne && state.airY <= 0.05 && state.rampCooldown <= 0 && speedMs >= 5) {
      state.airborne = true;
      state.airVy = 4.9 + Math.min(2.4, speedMs * 0.045);
      state.airY = 0.04;
      state.airTime = 0;
      state.rampCooldown = 0.85;
      events.jumpStarted = true;
    }

    // --- Airborne integration ---
    if (state.airborne) {
      state.airVy -= 9.4 * clampDt;
      state.airY += state.airVy * clampDt;
      state.airTime += clampDt;
      if (state.airY <= 0) {
        state.airY = 0;
        state.airVy = 0;
        state.airborne = false;
        state.lastAirTimeSec = state.airTime;
        events.jumpLanded = true;
        events.airTimeSec = state.airTime;
        state.airTime = 0;
      }
    }

    // --- Blaster lock + firing ---
    const target = pickLockTarget(this.entities, playerS, playerX);
    if (target) {
      state.lockId = target.id;
      state.lockActive = true;
      state.lockDs = target.s - playerS;
      state.lockDx = target.x - playerX;
      state.lockY = target.y;
      state.lockName = (DRONE_SPECS[target.variant] ?? DRONE_SPECS.scout).name;
      state.lockVariant = target.variant;
      const phase = getDronePhase(target.variant, target.chargeTimer);
      state.lockPhase = phase.phase;
      state.lockCharge = phase.chargeProgress;
      state.lockReload = phase.reloadProgress;
      state.lockShield = target.shieldCharges;
      state.lockHpPct = Math.max(0, Math.min(1, target.hp / Math.max(1, target.maxHp || DRONE_SPECS[target.variant]?.hp || 1)));
    } else {
      state.lockId = 0;
      state.lockActive = false;
      state.lockDs = 0;
      state.lockDx = 0;
      state.lockY = 0;
      state.lockName = '';
      state.lockVariant = '';
      state.lockPhase = '';
      state.lockCharge = 0;
      state.lockReload = 0;
      state.lockShield = 0;
      state.lockHpPct = 0;
    }

    if (input.fire && state.fireCooldown <= 0) {
      if (state.blaster >= ACTION_CONFIG.blasterCost) {
        state.blaster -= ACTION_CONFIG.blasterCost;
        state.fireCooldown = ACTION_CONFIG.fireCooldownSec;
        state.rechargeDelay = ACTION_CONFIG.blasterRechargeDelay;
        const shot: ActionShotEvent = target
          ? { targetId: target.id, hit: true, tx: target.x, ty: target.y, ds: target.s - playerS }
          : { targetId: 0, hit: false, tx: playerX, ty: 1.35, ds: 42 };
        events.shotsFired.push(shot);
        if (target) {
          const res = damageDrone(target, 1);
          events.dronesHit++;
          state.hitMarker = 0.22;
          if (res.absorbed) {
            events.droneDeflects.push({
              id: target.id,
              x: target.x,
              y: target.y,
              ds: target.s - playerS,
              variant: target.variant
            });
          } else if (res.killed) {
            events.dronesKilled.push({
              id: target.id,
              x: target.x,
              y: target.y,
              ds: target.s - playerS,
              score: (DRONE_SPECS[target.variant] ?? DRONE_SPECS.scout).score,
              variant: target.variant
            });
          }
        }
      } else {
        state.fireCooldown = 0.3;
        events.shotsDry = true;
      }
    }

    // --- Entity simulation & collisions ---
    const prevSweep = speedMs * clampDt + 0.35;
    const riderY = state.airY + 0.8;
    let crosswalkAlerted = false;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.active) continue;
      const ds = e.s - playerS;
      const dx = e.x - playerX;

      switch (e.kind) {
        case 'crosswalk': {
          if (ds > 16 && ds < 82 && state.pedAlertTimer <= 0 && !crosswalkAlerted) {
            events.pedestrianAlert = true;
            crosswalkAlerted = true;
            state.pedAlertTimer = 1.6;
          }
          break;
        }
        case 'pedestrian': {
          // Walk across the road at human pace
          e.x += e.vx * clampDt;
          const cdx = e.x - playerX;
          const crossed = ds <= 0.9 && ds >= -prevSweep - 0.9;
          if (crossed && Math.abs(cdx) < 0.68 && state.airY < 0.8 && !e.done) {
            e.done = true;
            events.pedestrianHit = true;
            state.health = 0;
            state.damageFlash = 1;
          } else if (crossed && Math.abs(cdx) >= 0.68 && Math.abs(cdx) <= 1.75 && speedMs >= 14 && !e.used && !e.done) {
            e.used = true;
            events.nearMissPed++;
          }
          break;
        }
        case 'coin':
        case 'nitro':
        case 'shield':
        case 'repair': {
          const swept = ds <= 1.4 && ds >= -prevSweep - 1.4;
          if (!swept) break;
          if (Math.abs(dx) > ACTION_CONFIG.pickupRadiusM) break;
          if (Math.abs(riderY - e.y) > 1.75) break;
          e.done = true;
          if (e.kind === 'coin') {
            events.coinPickups++;
            events.coinScore += COIN_VALUE.coin;
            state.nitro = Math.min(100, state.nitro + 3.5);
            state.blaster = Math.min(100, state.blaster + 2.5);
          } else {
            events.powerups.push(e.kind);
            if (e.kind === 'nitro') state.nitro = Math.min(100, state.nitro + COIN_VALUE.nitro);
            else if (e.kind === 'shield') state.shield = Math.min(100, state.shield + COIN_VALUE.shield);
            else state.health = Math.min(state.maxHealth, state.health + COIN_VALUE.repair);
          }
          break;
        }
        case 'cone':
        case 'debris':
        case 'barricade': {
          if (e.done || state.invuln > 0 || state.airY >= 0.95) break;
          const swept = ds <= 1.25 && ds >= -prevSweep - 1.25;
          if (!swept) break;
          if (Math.abs(dx) > e.radius + 0.34) break;
          e.done = true;
          state.invuln = 0.38;
          applyDamage(state, events, OBSTACLE_DAMAGE[e.kind]);
          events.obstacleHits.push({ kind: e.kind, side: dx >= 0 ? 1 : -1, x: e.x, ds });
          break;
        }
        case 'ramp': {
          if (e.done || state.airborne || state.rampCooldown > 0 || state.airY > 0.2) break;
          const swept = ds <= 1.9 && ds >= -prevSweep - 1.6;
          if (!swept) break;
          if (Math.abs(dx) > 1.5 || speedMs < 12) break;
          state.airborne = true;
          state.airVy = 5.0 + Math.min(3.3, speedMs * 0.045);
          state.airY = Math.max(state.airY, 0.04);
          state.airTime = 0;
          state.rampCooldown = 0.9;
          events.jumpStarted = true;
          break;
        }
        case 'drone': {
          if (e.done) break;
          const spec = DRONE_SPECS[e.variant] ?? DRONE_SPECS.scout;
          e.s += e.speedMs * clampDt;
          // Variant movement styles: scouts weave tightly, gunships strafe wide
          // and steady, mortar drones hold high and drift gently.
          if (e.variant === 'gunship') {
            e.x = e.baseX + Math.sin(this.time * 0.78 + e.phase) * 0.85;
            e.y = e.baseY + Math.sin(this.time * 1.7 + e.phase) * 0.09;
          } else if (e.variant === 'mortar') {
            e.x = e.baseX + Math.sin(this.time * 0.9 + e.phase) * 0.24;
            e.y = e.baseY + Math.sin(this.time * 1.9 + e.phase) * 0.15;
          } else {
            e.x = e.baseX + Math.sin(this.time * 1.4 + e.phase) * 0.35;
            e.y = e.baseY + Math.sin(this.time * 2.3 + e.phase) * 0.22;
          }
          e.hitFlash = Math.max(0, e.hitFlash - clampDt);
          const ddx = e.x - playerX;
          const nowDs = e.s - playerS;
          if (nowDs > spec.minRangeM && nowDs < spec.maxRangeM && Math.abs(ddx) < 5.0) {
            e.chargeTimer -= clampDt;
            if (e.chargeTimer <= 0) {
              // Fire: start the visible reload, then charge up again.
              e.chargeTimer = spec.reloadSec + spec.chargeSec;
              const dmg = spec.damage;
              const hadShield = state.shield > 0;
              const absorbed = Math.min(state.shield, dmg);
              state.shield = Math.max(0, state.shield - absorbed);
              if (state.health > 0) {
                state.health = Math.max(0, state.health - (dmg - absorbed));
              }
              state.damageFlash = Math.max(state.damageFlash, 0.55);
              if (hadShield && state.shield <= 0) events.shieldBreak = true;
              events.droneZaps.push({ side: ddx >= 0 ? 1 : -1, damage: dmg, x: e.x, y: e.y, s: e.s, variant: e.variant });
              if (state.health <= 0) events.wrecked = true;
            }
          } else if (e.chargeTimer > spec.chargeSec) {
            // Off the firing line: finish reloading.
            e.chargeTimer = Math.max(spec.chargeSec, e.chargeTimer - clampDt * 0.7);
          } else if (e.chargeTimer < spec.chargeSec) {
            // Off the firing line: hold a loaded charge.
            e.chargeTimer = Math.min(spec.chargeSec, e.chargeTimer + clampDt * 0.8);
          }
          break;
        }
      }

      if (e.done) {
        e.active = false;
        continue;
      }
      // Despawn behind the rider
      const nowRel = e.s - playerS;
      if (nowRel < -30 || (e.kind === 'pedestrian' && Math.abs(e.x) > ROAD_HALF_WIDTH + 2.0 && nowRel < 12)) {
        e.active = false;
      }
    }
  }
}
