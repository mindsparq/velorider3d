import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLASTER_MAX_LEVEL,
  getBlasterStats,
  getBlasterUpgradeCost,
  getVehicleHp,
  pickAutoTarget
} from '../src/game/autofire';

function car(id: number, x: number, s: number, arch = 'sedan', width = 1.82, height = 1.45) {
  return { id, active: true, x, s, archetype: { id: arch, width, height } };
}

function ped(id: number, x: number, s: number) {
  return { id, kind: 'pedestrian', active: true, done: false, x, y: 0.5, s, hp: 1 };
}

test('fire intensity upgrades scale damage, range, fire rate and energy cost', () => {
  const lvl0 = getBlasterStats(0);
  const lvl5 = getBlasterStats(5);
  assert.equal(lvl0.damage, 1);
  assert.equal(lvl5.damage, 3);
  assert.ok(lvl5.rangeM > lvl0.rangeM);
  assert.ok(lvl5.cooldownSec < lvl0.cooldownSec);
  assert.ok(lvl5.energyCost <= lvl0.energyCost);
  assert.equal(getBlasterStats(99).level, BLASTER_MAX_LEVEL);
  assert.equal(getBlasterStats(-3).level, 0);

  let prev = 0;
  for (let l = 0; l < BLASTER_MAX_LEVEL; l++) {
    const cost = getBlasterUpgradeCost(l);
    assert.ok(cost !== null && cost > prev);
    prev = cost!;
  }
  assert.equal(getBlasterUpgradeCost(BLASTER_MAX_LEVEL), null);
  assert.ok(getVehicleHp('bus') > getVehicleHp('sedan'));
  assert.ok(getVehicleHp('compact') <= getVehicleHp('sedan'));
});

test('auto-fire picks the nearest vehicle or pedestrian ahead inside the lane cone', () => {
  const cars = [car(1, 0, 40), car(2, 1.8, 18), car(3, -5.4, 10)];
  // Rider in lane centre x=0: car 2 is nearest and in-lane; car 3 is far left
  const t = pickAutoTarget(0, 0, 0, cars, [], 40);
  assert.equal(t?.kind, 'car');
  assert.equal(t?.id, 2);
  // Car behind is ignored
  assert.equal(pickAutoTarget(60, 0, 0, [car(9, 0, 50)], [], 40), null);
  // Out-of-lane car ignored
  assert.equal(pickAutoTarget(0, -3.6, 0, [car(1, 1.8, 12)], [], 40), null);
  // Range respected
  assert.equal(pickAutoTarget(0, 0, 0, [car(1, 0, 50)], [], 40), null);
});

test('auto-fire targets pedestrians in the lane and respects existing vehicle HP', () => {
  const cars = [car(1, 0, 40, 'sedan')];
  const peds = [ped(7, 0.2, 22)];
  const t = pickAutoTarget(0, 0, 0, cars, peds, 50);
  assert.equal(t?.kind, 'pedestrian');
  assert.equal(t?.id, 7);
  const hpMap = new Map<number, number>([[1, 1]]);
  const t2 = pickAutoTarget(0, 0, 0, cars, [], 50, hpMap);
  assert.equal(t2?.kind, 'car');
  assert.equal(t2?.hpLeft, 1);
});

test('auto-fire also targets hostile drones in a wider cone ahead', () => {
  const drones = [{ id: 4, kind: 'drone', active: true, done: false, x: 2.4, y: 2.2, s: 26, hp: 2 }];
  const t = pickAutoTarget(0, 0, 0, [], drones, 40);
  assert.equal(t?.kind, 'drone');
  assert.equal(t?.id, 4);
  assert.equal(t?.hpLeft, 2);
});
