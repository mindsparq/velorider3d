import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSteer,
  computeScreenGravityX,
  computeTiltSteer,
  computeTouchSteer,
  normalizeScreenAngle
} from '../src/game/steering';

test('touch-zone steering is analog, symmetric and dead-zoned at centre', () => {
  assert.equal(computeTouchSteer(500, 1000), 0);
  assert.equal(computeTouchSteer(520, 1000), 0);
  const left = computeTouchSteer(100, 1000);
  const right = computeTouchSteer(900, 1000);
  assert.ok(left < -0.7 && left >= -1);
  assert.ok(right > 0.7 && right <= 1);
  assert.ok(Math.abs(left + right) < 1e-9);
  assert.ok(Math.abs(computeTouchSteer(300, 1000) + 0.36) < 0.08);
  assert.equal(computeTouchSteer(-50, 1000), -1);
  assert.equal(computeTouchSteer(2000, 1000), 1);
  assert.equal(computeTouchSteer(NaN, 1000), 0);
  assert.equal(computeTouchSteer(500, 0), 0);
});

test('portrait upright gives zero lateral gravity; tilting right lowers right side', () => {
  // Upright portrait, level: no lateral gravity
  assert.ok(Math.abs(computeScreenGravityX(90, 0, 0)) < 1e-6);
  // Sideways roll near upright couples into beta/gamma: right edge down reads positive
  const right = computeScreenGravityX(65, 90, 0);
  assert.ok(right > 0.3);
  const left = computeScreenGravityX(65, -90, 0);
  assert.ok(left < -0.3);
  assert.ok(Math.abs(left + right) < 1e-6);
  // Leaning back slightly with a small right-side tilt also reads positive
  assert.ok(computeScreenGravityX(70, 30, 0) > 0.1);
});

test('landscape (90 and 270 deg) maps tilt to the screen right axis', () => {
  // Landscape CCW (angle 90) upright: beta 0, gamma -90
  assert.ok(Math.abs(computeScreenGravityX(0, -90, 90)) < 1e-6);
  // Reverse landscape (angle 270) upright: beta 0, gamma 90
  assert.ok(Math.abs(computeScreenGravityX(0, 90, 270)) < 1e-6);
  // Rocking right side down in landscape CCW: beta positive
  assert.ok(computeScreenGravityX(20, -90, 90) > 0.3);
  assert.ok(computeScreenGravityX(-20, -90, 90) < -0.3);
  // Reverse landscape: beta negative means right side down
  assert.ok(computeScreenGravityX(-20, 90, 270) > 0.3);
  assert.ok(computeScreenGravityX(20, 90, 270) < -0.3);
  assert.equal(normalizeScreenAngle(-90), 270);
  assert.equal(normalizeScreenAngle(450), 90);
  assert.equal(normalizeScreenAngle(0), 0);
});

test('tilt steering respects neutral, dead zone, sensitivity and clamping', () => {
  const neutral = 0.1;
  assert.equal(computeTiltSteer(0.1, neutral, 1), 0);
  assert.equal(computeTiltSteer(0.12, neutral, 1), 0);
  const soft = computeTiltSteer(0.35, neutral, 0.6);
  const normal = computeTiltSteer(0.35, neutral, 1.0);
  const hard = computeTiltSteer(0.35, neutral, 1.8);
  assert.ok(soft > 0 && soft < normal && normal < hard);
  assert.equal(computeTiltSteer(-0.9, neutral, 3), -1);
  assert.equal(computeTiltSteer(0.9, neutral, 3), 1);
  assert.ok(Math.abs(computeTiltSteer(0.35, neutral, 1) + computeTiltSteer(neutral - 0.25, neutral, 1)) < 1e-9);
  assert.equal(clampSteer(5), 1);
  assert.equal(clampSteer(-5), -1);
});
