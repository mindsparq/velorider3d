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
  getLineText,
  getVoiceActor,
  pickContextualEvent
} from '../src/game/banter';

test('banter data covers all situational events and every EN/NE/HI neural clip exists', () => {
  const events = getBanterEvents();
  const required = [
    'start', 'collision_warn', 'dodge_relief', 'hit', 'recovery', 'crash', 'zap',
    'jump', 'airborne', 'landing', 'stunt', 'near_miss',
    'powerup', 'mega_powerup', 'checkpoint_dance', 'level_up',
    'overtake', 'combo_streak', 'vehicle_down', 'drone_down', 'low_health',
    'speed_150', 'speed_200', 'speed_250',
    'ctx_rain', 'ctx_snow', 'ctx_night', 'ctx_wrong_way', 'ctx_heavy_traffic', 'ctx_calm', 'drone_banter'
  ] as const;
  for (const r of required) {
    assert.ok(events.includes(r), `missing required event ${r}`);
  }
  for (const ev of events) {
    const pool = getExchanges(ev);
    assert.ok(pool.length > 0, `event ${ev} has exchanges`);
    for (const ex of pool) {
      assert.ok(ex.lines.length > 0);
      for (const lineId of ex.lines) {
        const line = getLine(lineId);
        assert.ok(line, `line ${lineId} exists`);
        if (line!.speaker === 'rider') {
          assert.ok(line!.ne && line!.ne.length > 0, `line ${lineId} missing ne`);
          assert.ok(line!.hi && line!.hi.length > 0, `line ${lineId} missing hi`);
          assert.equal(getClipId(line!, 'female', 'en'), `en/${lineId}_f`);
          assert.equal(getClipId(line!, 'male', 'ne'), `ne/${lineId}_m`);
          assert.equal(getClipId(line!, 'female', 'hi'), `hi/${lineId}_f`);
          assert.equal(getLineText(line!, 'ne'), line!.ne);
          assert.equal(getLineText(line!, 'hi'), line!.hi);
          assert.equal(getVoiceActor(line!, 'female'), 'rider_f');
          assert.equal(getVoiceActor(line!, 'male'), 'rider_m');
        } else if (line!.speaker === 'crew') {
          assert.equal(getVoiceActor(line!, 'female'), 'crew');
          assert.equal(getClipId(line!, 'female', 'ne'), `en/${lineId}`);
        } else {
          assert.ok(line!.actor === 'enemy_m' || line!.actor === 'enemy_f');
          assert.equal(getClipId(line!, 'female', 'ne'), `en/${lineId}`);
        }
      }
    }
  }
  const ids = getAllClipIds(['en', 'ne', 'hi']);
  const dir = join(process.cwd(), 'public', 'audio', 'voice');
  for (const id of ids) {
    assert.ok(existsSync(join(dir, `${id}.mp3`)), `missing voice clip ${id}.mp3`);
  }
});

test('BanterDirector locks activePriority during playback so routine events never stomp mid-sentence', () => {
  const dir = new BanterDirector({ rng: () => 0.25 });
  dir.reset(0);
  const played: string[] = [];
  const onPlay = (id: string) => { played.push(id); return 2.0; };

  assert.equal(dir.trigger('jump', 0), true);
  dir.update(0.01, true, onPlay);
  assert.equal(played.length, 1);
  assert.equal(dir.isBusy(), true, 'director must stay busy while 2.0s audio is playing');

  // Routine events must NOT interrupt mid-sentence
  assert.equal(dir.trigger('overtake', 0), false);
  assert.equal(dir.trigger('powerup', 0), false);
  assert.equal(dir.trigger('near_miss', 0), false);

  // Truly urgent collision_warn MAY interrupt active jump reaction
  assert.equal(dir.trigger('collision_warn', 0), true);
  assert.equal(dir.consumeInterrupt(), true);
  dir.update(0.01, true, onPlay);
  assert.equal(played.length, 2);

  // Once the clip finishes (2.0s elapsed), director unlocks cleanly
  dir.update(2.1, true, onPlay);
  assert.equal(dir.isBusy(), false);
});

test('BanterDirector shuffle-bag exhausts every variation before repeating', () => {
  const dir = new BanterDirector({ rng: () => 0.42 });
  dir.reset(0);
  const total = getExchanges('collision_warn').length;
  assert.ok(total >= 4);
  const seen = new Set<string>();
  for (let i = 0; i < total; i++) {
    assert.equal(dir.trigger('collision_warn', 0), true);
    let exId = '';
    dir.update(0.01, true, (_l, ex) => { exId = ex; return 0.5; });
    seen.add(exId);
    dir.update(13, true, () => 0.5);
  }
  assert.equal(seen.size, total, 'shuffle-bag must play every unique variation before repeating');
});

test('pickContextualEvent only picks drone_banter when drones are active and matches live weather/lane', () => {
  const base = { speedKmh: 120, combo: 0, wrongWay: false, weather: 'dry' as const, mood: 'sunset' as const, dronesActive: 0, trafficCloseCount: 1, healthPct: 100 };
  assert.equal(pickContextualEvent(base), 'ctx_calm');
  assert.equal(pickContextualEvent({ ...base, weather: 'rain' }), 'ctx_rain');
  assert.equal(pickContextualEvent({ ...base, weather: 'snow' }), 'ctx_snow');
  assert.equal(pickContextualEvent({ ...base, mood: 'night' }), 'ctx_night');
  assert.equal(pickContextualEvent({ ...base, wrongWay: true }), 'ctx_wrong_way');
  assert.equal(pickContextualEvent({ ...base, trafficCloseCount: 4 }), 'ctx_heavy_traffic');
  assert.equal(pickContextualEvent({ ...base, dronesActive: 1 }), 'drone_banter');
});
