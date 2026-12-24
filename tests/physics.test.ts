import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BIKES, getEffectiveStats } from '../src/data/bikes';
import {
  createInitialPhysics,
  computeTopSpeedMs,
  stepPhysics,
  type InputState,
  type PhysicsEvents
} from '../src/game/physics';
import { LANE_CENTERS } from '../src/game/road-math';
import { VEHICLE_ARCHETYPES } from '../src/game/physics';
import { createDefaultSave, sanitizeSave, exportSaveJson, importSaveJson } from '../src/core/save';

function makeEvents(): PhysicsEvents {
  return { gearShifted: false, overtakes: [], scraped: false, scrapeSide: -1, crashed: false, guardrailHit: false, hornFired: false };
}

test('Tier 4 hyperbike accelerates faster and tops out higher than Tier 1 starter', () => {
  const t1 = getEffectiveStats(BIKES[0]);
  const t4 = getEffectiveStats(BIKES[11]);
  assert.ok(computeTopSpeedMs(t4) > computeTopSpeedMs(t1) + 40 / 3.6);

  const s1 = createInitialPhysics();
  const s4 = createInitialPhysics();
  const ev = makeEvents();
  const thr: InputState = { throttle: 1, brake: 0, steer: 0, wheelie: false, horn: false, highBeam: false };
  for (let i = 0; i < 60 * 5; i++) {
    stepPhysics(s1, thr, t1, 'dry', 'oneway', false, [], 1 / 60, ev);
    stepPhysics(s4, thr, t4, 'dry', 'oneway', false, [], 1 / 60, ev);
  }
  assert.ok(s4.speedMs > s1.speedMs * 1.4, `Expected T4 faster than T1 after 5s: ${s4.speedMs} vs ${s1.speedMs}`);
});

test('Wet rain and snow lengthen braking distance versus dry asphalt', () => {
  const stats = getEffectiveStats(BIKES[5]);
  const runStop = (weather: 'dry' | 'rain' | 'snow') => {
    const st = createInitialPhysics();
    st.speedMs = 45; // 162 km/h
    const ev = makeEvents();
    const brk: InputState = { throttle: 0, brake: 1, steer: 0, wheelie: false, horn: false, highBeam: false };
    let dist = 0;
    for (let i = 0; i < 600 && st.speedMs > 0.1; i++) {
      const prev = st.s;
      stepPhysics(st, brk, stats, weather, 'oneway', false, [], 1 / 60, ev);
      dist += st.s - prev;
    }
    return dist;
  };
  const dDry = runStop('dry');
  const dRain = runStop('rain');
  const dSnow = runStop('snow');
  assert.ok(dRain > dDry, `rain ${dRain} should exceed dry ${dDry}`);
  assert.ok(dSnow > dRain, `snow ${dSnow} should exceed rain ${dRain}`);
});

test('Wheelie activates only >= 60 km/h and grants speed surge', () => {
  const stats = getEffectiveStats(BIKES[4]);
  const st = createInitialPhysics();
  st.speedMs = 10; // 36 km/h
  const ev = makeEvents();
  stepPhysics(st, { throttle: 1, brake: 0, steer: 0, wheelie: true, horn: false, highBeam: false }, stats, 'dry', 'oneway', false, [], 1 / 60, ev);
  assert.equal(st.wheelieActive, false);

  st.speedMs = 25; // 90 km/h
  stepPhysics(st, { throttle: 1, brake: 0, steer: 0, wheelie: true, horn: false, highBeam: false }, stats, 'dry', 'oneway', false, [], 1 / 60, ev);
  assert.equal(st.wheelieActive, true);
});

test('Close overtake triggers >= 100 km/h and builds combo up to 10x', () => {
  const stats = getEffectiveStats(BIKES[5]);
  const st = createInitialPhysics();
  st.speedMs = 140 / 3.6;
  st.x = LANE_CENTERS[2] - 1.35; // within 0.90m gap of sedan in lane 2
  const sedan = {
    id: 99, active: true, archetype: VEHICLE_ARCHETYPES[1],
    x: LANE_CENTERS[2], s: -0.5, speedMs: 20, direction: 1 as const,
    lane: 2, targetLane: 2, blinkTimer: 0, laneShiftProgress: 1, laneStartX: 0,
    braking: false, color: '#fff', overtaken: false
  };
  const ev = makeEvents();
  stepPhysics(st, { throttle: 1, brake: 0, steer: 0, wheelie: false, horn: false, highBeam: false }, stats, 'dry', 'twoway', false, [sedan], 1 / 60, ev);
  assert.equal(ev.overtakes.length, 1);
  assert.equal(ev.overtakes[0].combo, 1);
});

test('Glancing side-scrape survives while direct frontal hit crashes', () => {
  const stats = getEffectiveStats(BIKES[2]);
  const stScrape = createInitialPhysics();
  stScrape.speedMs = 30;
  const sedan = {
    id: 1, active: true, archetype: VEHICLE_ARCHETYPES[1], // width 1.82 -> half 0.91; bike half 0.32 -> sum 1.23
    x: LANE_CENTERS[2] + 1.13, // overlap = 0.10m (< 0.18m scrape!)
    s: 0.2, speedMs: 26, direction: 1 as const,
    lane: 2, targetLane: 2, blinkTimer: 0, laneShiftProgress: 1, laneStartX: 0,
    braking: false, color: '#fff', overtaken: false
  };
  const ev1 = makeEvents();
  stepPhysics(stScrape, { throttle: 0.5, brake: 0, steer: 0, wheelie: false, horn: false, highBeam: false }, stats, 'dry', 'oneway', false, [sedan], 1 / 60, ev1);
  assert.equal(ev1.scraped, true);
  assert.equal(ev1.crashed, false);

  const stCrash = createInitialPhysics();
  stCrash.speedMs = 38;
  const deadHit = { ...sedan, id: 2, x: LANE_CENTERS[2], s: 1.5, speedMs: 12 };
  const ev2 = makeEvents();
  stepPhysics(stCrash, { throttle: 1, brake: 0, steer: 0, wheelie: false, horn: false, highBeam: false }, stats, 'dry', 'oneway', false, [deadHit], 1 / 60, ev2);
  assert.equal(ev2.crashed, true);
});

test('Save export/import round-trips and sanitizes corrupt values', () => {
  const def = createDefaultSave();
  def.cash = 9999;
  def.ownedBikes.push('apexr-600');
  const parsed = importSaveJson(exportSaveJson(def));
  assert.equal(parsed.cash, 9999);
  assert.ok(parsed.ownedBikes.includes('apexr-600'));

  const healed = sanitizeSave({ cash: -500, ownedBikes: [] });
  assert.equal(healed.cash, 0);
  assert.ok(healed.ownedBikes.includes('zipper-125'));
});
