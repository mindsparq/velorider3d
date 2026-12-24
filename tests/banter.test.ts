import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  BanterDirector,
  getAllClipIds,
  getBanterEvents,
  getClipId,
  getExchanges,
  getLine,
  getVoiceActor
} from '../src/game/banter';

test('banter data references valid lines and every rider line has male + female clips', () => {
  const events = getBanterEvents();
  assert.ok(events.includes('start'));
  assert.ok(events.includes('ambient'));
  assert.ok(events.includes('zap'));
  for (const ev of events) {
    const pool = getExchanges(ev);
    assert.ok(pool.length > 0, `event ${ev} has exchanges`);
    for (const ex of pool) {
      assert.ok(ex.lines.length > 0);
      for (const lineId of ex.lines) {
        const line = getLine(lineId);
        assert.ok(line, `line ${lineId} exists`);
        if (line!.speaker === 'rider') {
          assert.equal(line!.actor, undefined);
          assert.equal(getClipId(line!, 'female'), `${lineId}_f`);
          assert.equal(getClipId(line!, 'male'), `${lineId}_m`);
          assert.equal(getVoiceActor(line!, 'female'), 'rider_f');
          assert.equal(getVoiceActor(line!, 'male'), 'rider_m');
        } else {
          assert.ok(line!.actor === 'enemy_m' || line!.actor === 'enemy_f');
          assert.equal(getVoiceActor(line!, 'female'), line!.actor);
          assert.equal(getVoiceActor(line!, 'male'), line!.actor);
        }
      }
    }
  }
  const ids = getAllClipIds();
  assert.ok(ids.some(id => id.endsWith('_f')));
  assert.ok(ids.some(id => id.endsWith('_m')));
  const dir = join(process.cwd(), 'public', 'audio', 'voice');
  for (const id of ids) {
    assert.ok(existsSync(join(dir, `${id}.mp3`)), `missing voice clip ${id}.mp3`);
  }
  // Both enemy voices should exist in the script.
  const actors = new Set(
    [...new Set(getBanterEvents().flatMap(ev => getExchanges(ev).flatMap(ex => ex.lines)))]
      .map(id => getLine(id)!)
      .filter(l => l.speaker === 'enemy')
      .map(l => l.actor)
  );
  assert.ok(actors.has('enemy_m'));
  assert.ok(actors.has('enemy_f'));
});

test('BanterDirector chains exchange lines by clip duration and respects cooldowns', () => {
  const dir = new BanterDirector({ rng: () => 0 });
  dir.reset(0);
  const startEx = getExchanges('start')[0];
  assert.equal(dir.trigger('start', 0.5), true);
  assert.equal(dir.trigger('start', 0.5), false, 'start cannot retrigger');
  const played: Array<{ id: string; ex: string }> = [];
  const onPlay = (id: string, ex: string) => {
    played.push({ id, ex });
    return 1.0;
  };
  dir.update(0.4, true, onPlay);
  assert.equal(played.length, 0, 'waits for startDelay');
  dir.update(0.11, true, onPlay);
  assert.equal(played.length, 1);
  assert.equal(played[0].id, startEx.lines[0]);
  assert.equal(played[0].ex, startEx.id);
  // During the 1.0s clip nothing new starts
  dir.update(0.9, true, onPlay);
  assert.equal(played.length, 1);
  // Next line starts after clip + gap (0.18s)
  dir.update(0.3, true, onPlay);
  assert.equal(played.length, 2);
  assert.equal(played[1].id, startEx.lines[1]);
  assert.equal(dir.isBusy(), false, 'two-line exchange finished');
  // vehicle_down should fire once, then wait for cooldown
  assert.equal(dir.trigger('vehicle_down'), true);
  assert.equal(dir.trigger('vehicle_down'), false);
  dir.update(0.05, true, onPlay);
  assert.equal(played.length, 3);
});

test('BanterDirector ambient arguments fill quiet time and are interrupted by zap arrivals', () => {
  const dir = new BanterDirector({ rng: () => 0.5 });
  dir.reset(0);
  const played: Array<{ id: string; ex: string }> = [];
  const onPlay = (id: string, ex: string) => {
    played.push({ id, ex });
    return 0.5;
  };
  // No cue before ambient delay (~13s)
  dir.update(5, true, onPlay);
  assert.equal(played.length, 0);
  dir.update(9, true, onPlay);
  assert.equal(played.length, 1);
  const ambientEx = played[0].ex;
  assert.ok(ambientEx.startsWith('ex_amb_'));
  // Zap (higher priority) interrupts the rest of the ambient argument
  assert.equal(dir.trigger('zap'), true);
  dir.update(0.06, true, onPlay);
  assert.equal(played.length, 2);
  assert.ok(played[1].ex.startsWith('ex_zap_'));
  // Cooldown prevents ambient re-trigger while busy; nothing plays when canPlay=false
  const countBefore = played.length;
  dir.update(1.0, false, onPlay);
  assert.equal(played.length, countBefore);
});
