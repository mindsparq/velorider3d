// Auto-fire blaster tuning + target selection (pure, unit-testable).

export const BLASTER_MAX_LEVEL = 5;

export interface BlasterStats {
  level: number;
  damage: number;
  rangeM: number;
  cooldownSec: number;
  energyCost: number;
}

/** Fire intensity upgrades: each level adds damage, range and fire rate. */
export function getBlasterStats(level: number): BlasterStats {
  const lvl = Math.max(0, Math.min(BLASTER_MAX_LEVEL, Math.floor(Number.isFinite(level) ? level : 0)));
  return {
    level: lvl,
    damage: 1 + Math.floor(lvl / 2), // 1,1,2,2,3,3 (one-shots drones from level 2)
    rangeM: 38 + lvl * 5, // 38 .. 63 m
    cooldownSec: Number((0.22 - lvl * 0.018).toFixed(3)), // 0.22 .. 0.13 s
    energyCost: Math.max(5, 10 - Math.floor(lvl / 2)) // 10,10,9,9,8,8
  };
}

const BLASTER_COSTS = [350, 700, 1200, 1900, 2800] as const;

/** Cost to go from `currentLvl` to the next level, or null when maxed. */
export function getBlasterUpgradeCost(currentLvl: number): number | null {
  if (currentLvl < 0 || currentLvl >= BLASTER_MAX_LEVEL) return null;
  return BLASTER_COSTS[Math.floor(currentLvl)];
}

/** Vehicle toughness in blaster hits (scaled down by fire intensity damage). */
export function getVehicleHp(archetypeId: string): number {
  switch (archetypeId) {
    case 'compact':
    case 'coupe':
      return 2;
    case 'sedan':
    case 'suv':
    case 'pickup':
      return 3;
    case 'truck':
      return 5;
    case 'bus':
      return 6;
    default:
      return 2;
  }
}

export type AutoTargetKind = 'car' | 'pedestrian' | 'drone';

export interface AutoTargetCar {
  id: number;
  active: boolean;
  x: number;
  s: number;
  archetype: { id: string; width: number; height: number };
}

export interface AutoTargetEntity {
  id: number;
  kind: string;
  active: boolean;
  done: boolean;
  x: number;
  y: number;
  s: number;
  hp: number;
}

export interface AutoTarget {
  kind: AutoTargetKind;
  id: number;
  ds: number;
  x: number;
  y: number;
  hpLeft: number;
}

/**
 * Pick the nearest valid target ahead of the rider inside the auto-fire cone.
 * Vehicles and pedestrians only lock when roughly in the rider's lane; drones
 * use a slightly wider cone since they hover and weave.
 */
export function pickAutoTarget(
  playerS: number,
  playerX: number,
  playerAirY: number,
  cars: readonly AutoTargetCar[],
  entities: readonly AutoTargetEntity[],
  rangeM: number,
  carHpMap?: ReadonlyMap<number, number>
): AutoTarget | null {
  let best: AutoTarget | null = null;
  let bestDs = Infinity;
  const minDs = 4.5;

  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (!c.active) continue;
    const ds = c.s - playerS;
    if (ds < minDs || ds > rangeM || ds >= bestDs) continue;
    if (playerAirY > 2.2) continue;
    const tol = 1.35 + c.archetype.width * 0.25;
    if (Math.abs(c.x - playerX) > tol) continue;
    const hp = carHpMap?.get(c.id) ?? getVehicleHp(c.archetype.id);
    if (hp <= 0) continue;
    bestDs = ds;
    best = {
      kind: 'car',
      id: c.id,
      ds,
      x: c.x,
      y: Math.min(1.3, c.archetype.height * 0.55),
      hpLeft: hp
    };
  }

  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (!e.active || e.done) continue;
    const ds = e.s - playerS;
    if (ds < minDs || ds > rangeM || ds >= bestDs) continue;
    if (e.kind === 'drone') {
      if (Math.abs(e.x - playerX) > 3.1 + ds * 0.012) continue;
      const hp = Math.max(1, e.hp);
      bestDs = ds;
      best = { kind: 'drone', id: e.id, ds, x: e.x, y: e.y, hpLeft: hp };
    } else if (e.kind === 'pedestrian') {
      if (playerAirY > 1.6) continue;
      if (Math.abs(e.x - playerX) > 1.35) continue;
      bestDs = ds;
      best = { kind: 'pedestrian', id: e.id, ds, x: e.x, y: 1.0, hpLeft: 1 };
    }
  }

  return best;
}
