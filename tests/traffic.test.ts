import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TrafficWorld } from '../src/game/traffic-sim';

test('TrafficWorld solvable-corridor invariant holds across 50,000 simulated ticks', () => {
  const world = new TrafficWorld(44, 1337);
  world.reset('twoway', 34, 240, 1337);

  let playerS = 0;
  const playerSpeedMs = 155 / 3.6;
  const dt = 1 / 60;
  let violations = 0;

  for (let tick = 0; tick < 50_000; tick++) {
    playerS += playerSpeedMs * dt;
    world.step(dt, playerS, playerSpeedMs, 1.4);

    if (tick % 10 === 0) {
      for (let d = 20; d <= 160; d += 24) {
        const blocked = world.countBlockedLanesInWindow(playerS + d, 11);
        if (blocked >= 4) violations++;
      }
    }
  }

  assert.equal(violations, 0, `Expected 0 impossible 4-lane walls, saw ${violations}`);
});

test('Horn triggers lane shift yield for slower vehicle ahead', () => {
  const world = new TrafficWorld(20, 42);
  world.reset('oneway', 10, 220, 42);
  for (const c of world.cars) c.active = false;

  const car = world.cars[0];
  car.active = true;
  car.id = 1;
  car.lane = 2;
  car.targetLane = 2;
  car.x = 1.8;
  car.s = 25;
  car.direction = 1;
  car.speedMs = 18;
  car.blinkTimer = 0;
  car.laneShiftProgress = 1;

  world.triggerHorn(0, 1.8);
  assert.notEqual(car.targetLane, 2, 'Vehicle ahead should yield to adjacent lane on horn');
  assert.ok(car.blinkTimer > 0, 'Yielding vehicle must telegraph blinker');
});
