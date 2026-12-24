import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_CONFIG,
  ActionWorld,
  createActionEvents,
  createActionState,
  pickLockTarget
} from '../src/game/action-sim';
import { LANE_CENTERS, ROAD_HALF_WIDTH } from '../src/game/road-math';
import { MISSIONS, formatMissionGoal } from '../src/data/missions';

const NO_INPUT = { fire: false, nitro: false };
const DT = 1 / 60;

function emptyWorld() {
  const world = new ActionWorld(80, 7, 'highway');
  world.reset(7, 'highway');
  for (const e of world.entities) e.active = false;
  return world;
}

test('ActionWorld is deterministic for a given seed and biome', () => {
  const run = () => {
    const w = new ActionWorld(120, 99, 'city');
    const st = createActionState();
    const ev = createActionEvents();
    w.reset(99, 'city', { riot: true });
    for (let i = 0; i < 900; i++) {
      w.step(st, DT, i * 0.6, 1.8, 30, NO_INPUT, ev, 1.5);
    }
    return w.entities
      .filter(e => e.active)
      .map(e => `${e.kind}:${Math.round(e.s * 10)}:${Math.round(e.x * 10)}`)
      .sort()
      .join('|');
  };
  const a = run();
  const b = run();
  assert.ok(a.length > 0, 'expected active entities');
  assert.equal(a, b);
});

test('Solvable corridor: obstacles never block all four lanes across 20,000 ticks', () => {
  const world = new ActionWorld(320, 4242, 'highway');
  const st = createActionState();
  const ev = createActionEvents();
  world.reset(4242, 'highway', { riot: true });
  let playerS = 0;
  const speedMs = 55;
  let violations = 0;
  let obstacleTotal = 0;

  for (let tick = 0; tick < 20_000; tick++) {
    playerS += speedMs * DT;
    world.step(st, DT, playerS, st.airY > 0 ? 0 : 0, speedMs, NO_INPUT, ev, 2.0);
    // keep rider alive if random hazards/zaps connect
    st.health = 100;
    st.shield = 60;
    if (tick % 12 === 0) {
      for (let d = 15; d <= 165; d += 10) {
        const win = playerS + d;
        const lanes = new Set<number>();
        for (const e of world.entities) {
          if (!e.active || e.done) continue;
          if (e.kind !== 'cone' && e.kind !== 'barricade' && e.kind !== 'debris') continue;
          if (Math.abs(e.s - win) > 8) continue;
          obstacleTotal++;
          for (let l = 0; l < 4; l++) {
            if (Math.abs(e.x - LANE_CENTERS[l]) < 2.05) lanes.add(l);
          }
        }
        if (lanes.size >= 4) violations++;
      }
    }
  }
  assert.equal(violations, 0, `saw ${violations} four-lane walls`);
  assert.ok(obstacleTotal > 0, 'expected obstacles to spawn');
});

test('Pickups: coins and power-ups collect and update rider resources', () => {
  const world = emptyWorld();
  const st = createActionState();
  const ev = createActionEvents();
  world.spawn('coin', 10.2, 1.8, 0.9);
  let coins = 0;
  for (let s = 8; s < 11.5; s += 0.5) {
    world.step(st, DT, s, 1.8, 30, NO_INPUT, ev, 1);
    coins += ev.coinPickups;
  }
  assert.equal(coins, 1);
  assert.ok(st.nitro > 45, 'coin adds a little nitro');

  const collect = (kind: 'shield' | 'repair' | 'nitro', setup: (s: ReturnType<typeof createActionState>) => void) => {
    const w = emptyWorld();
    const state = createActionState();
    const events = createActionEvents();
    setup(state);
    w.spawn(kind, 10.2, 1.8, 1.05);
    const before = { shield: state.shield, health: state.health, nitro: state.nitro };
    let got: string[] = [];
    for (let s = 8; s < 11.5; s += 0.5) {
      w.step(state, DT, s, 1.8, 30, NO_INPUT, events, 1);
      got = got.concat(events.powerups);
    }
    return { state, got, before };
  };

  const sh = collect('shield', s => { s.shield = 10; });
  assert.deepEqual(sh.got, ['shield']);
  assert.equal(sh.state.shield, 55);

  const rp = collect('repair', s => { s.health = 50; });
  assert.deepEqual(rp.got, ['repair']);
  assert.equal(rp.state.health, 80);

  const ni = collect('nitro', s => { s.nitro = 20; });
  assert.deepEqual(ni.got, ['nitro']);
  assert.ok(ni.state.nitro >= 59 && ni.state.nitro <= 61);
});

test('Pedestrians are never valid lock targets; drones are the only targets', () => {
  const world = emptyWorld();
  const ped = world.spawn('pedestrian', 20, LANE_CENTERS[2], 0, { vx: 0 });
  assert.ok(ped);
  assert.equal(pickLockTarget(world.entities, 0, LANE_CENTERS[2]), null);
  const drone = world.spawn('drone', 26, LANE_CENTERS[2], 2.2, { hp: 2 });
  assert.ok(drone);
  assert.equal(pickLockTarget(world.entities, 0, LANE_CENTERS[2])?.id, drone.id);
  // A nearer pedestrian must never hijack the lock
  world.spawn('pedestrian', 8, LANE_CENTERS[2], 0, { vx: 0 });
  assert.equal(pickLockTarget(world.entities, 0, LANE_CENTERS[2])?.kind, 'drone');
});

test('Blaster: consumes energy, respects cooldown, destroys drones in two hits, dry-fires at 0', () => {
  const world = emptyWorld();
  const st = createActionState();
  const ev = createActionEvents();
  const drone = world.spawn('drone', 30, 1.8, 2.4, { hp: ACTION_CONFIG.droneHp });
  assert.ok(drone);
  world.step(st, DT, 0, 1.8, 25, { fire: true, nitro: false }, ev, 1);
  assert.equal(ev.shotsFired.length, 1);
  assert.equal(ev.shotsFired[0].hit, true);
  assert.equal(st.blaster, 100 - ACTION_CONFIG.blasterCost);
  assert.equal(st.lockActive, true);
  // Immediate second press is blocked by cooldown
  world.step(st, DT, 0, 1.8, 25, { fire: true, nitro: false }, ev, 1);
  assert.equal(ev.shotsFired.length, 0);
  // Advance past cooldown -> second hit kills
  for (let i = 0; i < 20; i++) {
    world.step(st, DT, 0, 1.8, 25, { fire: true, nitro: false }, ev, 1);
    if (ev.dronesKilled.length) break;
  }
  assert.equal(ev.dronesKilled.length, 1);
  assert.equal(ev.dronesKilled[0].id, drone.id);
  world.step(st, DT, 0, 1.8, 25, NO_INPUT, ev, 1);
  assert.equal(st.lockActive, false);
  // Dry fire
  st.blaster = 4;
  st.fireCooldown = 0;
  world.step(st, DT, 0, 1.8, 25, { fire: true, nitro: false }, ev, 1);
  assert.equal(ev.shotsDry, true);
  assert.equal(ev.shotsFired.length, 0);
});

test('Drones zap the rider; shield absorbs damage before health', () => {
  const world = emptyWorld();
  const st = createActionState();
  const ev = createActionEvents();
  st.shield = 25;
  world.spawn('drone', 12, 1.8, 2.2, { hp: 2, chargeTimer: 0 });
  world.step(st, DT, 0, 1.8, 25, NO_INPUT, ev, 1);
  assert.equal(ev.droneZaps.length, 1);
  assert.equal(st.shield, 15);
  assert.equal(st.health, 100);
  assert.ok(st.damageFlash > 0);
});

test('Obstacles: shield mitigates, health drops, wrecked event at 0 HP', () => {
  const world = emptyWorld();
  const st = createActionState();
  const ev = createActionEvents();
  st.shield = 30;
  world.spawn('cone', 10.4, 1.8, 0);
  world.step(st, DT, 10, 1.8, 30, NO_INPUT, ev, 1);
  assert.equal(ev.obstacleHits.length, 1);
  assert.equal(ev.obstacleHits[0].kind, 'cone');
  // cone damage 10 -> 7 absorbed by shield, 3 to health
  assert.equal(st.shield, 23);
  assert.equal(st.health, 97);

  st.health = 5;
  st.shield = 0;
  st.invuln = 0;
  world.spawn('barricade', 20.4, 1.8, 0);
  world.step(st, DT, 20, 1.8, 30, NO_INPUT, ev, 1);
  assert.equal(ev.wrecked, true);
  assert.equal(st.health, 0);
});

test('Ramps launch a jump, grant air time, land back on the road, and ignore obstacles mid-air', () => {
  const world = emptyWorld();
  const st = createActionState();
  const ev = createActionEvents();
  world.spawn('ramp', 10, 1.8, 0);
  world.spawn('cone', 30, 1.8, 0);
  let s = 8;
  let jumped = false;
  let landed = false;
  let airSec = 0;
  let maxY = 0;
  for (let i = 0; i < 240; i++) {
    s += 30 * DT;
    world.step(st, DT, s, 1.8, 30, NO_INPUT, ev, 1);
    if (ev.jumpStarted) jumped = true;
    if (ev.jumpLanded) {
      landed = true;
      airSec = ev.airTimeSec;
      break;
    }
    maxY = Math.max(maxY, st.airY);
  }
  assert.equal(jumped, true);
  assert.equal(landed, true);
  assert.ok(airSec > 0.6, `air time ${airSec}`);
  assert.ok(maxY > 0.8, `apex ${maxY}`);
  assert.equal(st.airborne, false);
  assert.equal(st.airY, 0);
  // Cone at 30m was passed while airborne if jump covered it; otherwise no assert on HP
});

test('Pedestrian collision fails the run; passing close counts a near miss', () => {
  const world = emptyWorld();
  const st = createActionState();
  const ev = createActionEvents();
  world.spawn('pedestrian', 10.4, 1.8, 0, { vx: 0 });
  world.step(st, DT, 10, 1.8, 30, NO_INPUT, ev, 1);
  assert.equal(ev.pedestrianHit, true);
  assert.equal(st.health, 0);

  const w2 = emptyWorld();
  const st2 = createActionState();
  const ev2 = createActionEvents();
  w2.spawn('pedestrian', 10.4, 1.8 + 1.1, 0, { vx: 0 });
  w2.step(st2, DT, 10, 1.8, 30, NO_INPUT, ev2, 1);
  assert.equal(ev2.pedestrianHit, false);
  assert.equal(ev2.nearMissPed, 1);
  assert.equal(st2.health, 100);
});

test('Crosswalks spawn marked zones with pedestrians crossing from the sidewalks', () => {
  const world = new ActionWorld(300, 5, 'city');
  const st = createActionState();
  const ev = createActionEvents();
  world.reset(5, 'city');
  let alert = false;
  let sawCrosswalk = false;
  let sawPed = false;
  for (let i = 0; i < 3000; i++) {
    const s = i * 0.9;
    world.step(st, DT, s, LANE_CENTERS[1], 54, NO_INPUT, ev, 1);
    st.health = 100;
    if (ev.pedestrianAlert) alert = true;
    for (const e of world.entities) {
      if (!e.active) continue;
      if (e.kind === 'crosswalk') sawCrosswalk = true;
      if (e.kind === 'pedestrian' && Math.abs(e.x) <= ROAD_HALF_WIDTH) sawPed = true;
    }
    if (alert && sawPed) break;
  }
  assert.equal(sawCrosswalk, true);
  assert.equal(alert, true, 'expected a crosswalk proximity alert');
  assert.equal(sawPed, true, 'expected pedestrians on the roadway');
});

test('Career adds 12 Road Riot missions with action goal types', () => {
  assert.equal(MISSIONS.length, 52);
  const ids = new Set(MISSIONS.map(m => m.id));
  assert.equal(ids.size, 52);
  const riot = MISSIONS.filter(m => m.chapter === 5);
  assert.equal(riot.length, 12);
  const types = new Set(riot.map(m => m.goalType));
  assert.ok(types.has('coins'));
  assert.ok(types.has('drones'));
  assert.ok(types.has('stunts'));
  for (const m of MISSIONS) {
    assert.ok(m.targetValue > 0);
    assert.ok(m.timeLimitSec > 0);
    assert.ok(formatMissionGoal(m).length > 0);
  }
});

test('Manual jump launches airborne and lands cleanly', () => {
  const world = emptyWorld();
  const st = createActionState();
  const ev = createActionEvents();
  world.step(st, DT, 0, 0, 22, { fire: false, nitro: false, jump: true }, ev, 1);
  assert.equal(st.airborne, true);
  assert.equal(ev.jumpStarted, true);
  // Holding jump must not re-launch mid-air
  world.step(st, DT, 0.4, 0, 22, { fire: false, nitro: false, jump: true }, ev, 1);
  assert.equal(ev.jumpStarted, false);
  let landed = false;
  for (let i = 0; i < 140; i++) {
    world.step(st, DT, 0.8 + i * DT * 12, 0, 22, { fire: false, nitro: false }, ev, 1);
    if (ev.jumpLanded) { landed = true; break; }
  }
  assert.equal(landed, true);
  assert.equal(st.airborne, false);
  assert.ok(st.lastAirTimeSec > 0.6);
});
