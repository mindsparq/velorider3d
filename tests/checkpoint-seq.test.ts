import assert from 'node:assert/strict';
import test from 'node:test';
import { awardRiderXp, createDefaultSave, xpForNextLevel } from '../src/core/save';
import { CheckpointSequence, computeTimeRating } from '../src/game/checkpoint-seq';

test('computeTimeRating grades fast, medium, and slow checkpoints into S/A/B', () => {
  assert.equal(computeTimeRating(150, 10).rank, 'S');
  assert.equal(computeTimeRating(80, 26).rank, 'S');
  assert.equal(computeTimeRating(110, 10).rank, 'A');
  assert.equal(computeTimeRating(70, 5).rank, 'B');
});

test('CheckpointSequence progresses through stop -> dismount -> walk_grab -> happy_dance -> remount', () => {
  const seq = new CheckpointSequence();
  assert.equal(seq.isActive(), false);
  seq.trigger(1500, 0, 145, 25);
  assert.equal(seq.isActive(), true);
  assert.equal(seq.getPhase(), 'stop');

  const seen = new Set<string>(['stop']);
  let grabs = 0;
  let finished = false;
  for (let i = 0; i < 400; i++) {
    const out = seq.update(1 / 60);
    if (out.active) seen.add(out.phase);
    if (out.powerGrabbed) grabs++;
    if (out.finished) {
      finished = true;
      break;
    }
  }
  assert.equal(grabs, 1, 'Mega Power Core reward must fire exactly once');
  assert.equal(finished, true);
  assert.equal(seq.isActive(), false);
  for (const p of ['stop', 'dismount', 'walk_grab', 'happy_dance', 'remount']) {
    assert.ok(seen.has(p), `expected phase ${p} to run`);
  }
});

test('CheckpointSequence.skip grants power reward once and resets state', () => {
  const seq = new CheckpointSequence();
  seq.trigger(1500, 0, 110, 15);
  const res = seq.skip();
  assert.equal(res.powerGrabbed, true);
  assert.equal(res.finished, true);
  assert.equal(res.rating.rank, 'A');
  assert.equal(seq.isActive(), false);
  const res2 = seq.skip();
  assert.equal(res2.powerGrabbed, false);
});

test('awardRiderXp advances rider levels cleanly across thresholds', () => {
  const save = createDefaultSave();
  assert.equal(save.riderLevel, 1);
  assert.equal(save.riderXp, 0);

  const r1 = awardRiderXp(save, 100);
  assert.equal(r1.leveledUp, false);
  assert.equal(save.riderLevel, 1);
  assert.equal(save.riderXp, 100);

  const r2 = awardRiderXp(save, xpForNextLevel(1));
  assert.equal(r2.leveledUp, true);
  assert.equal(save.riderLevel, 2);
  assert.equal(r2.newLevel, 2);
});
