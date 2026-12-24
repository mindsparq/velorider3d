import raw from './banter-data.json';
import type { BiomeId, RiderVoice, TimeMood, VoiceLanguage, WeatherId } from '../core/types';

/**
 * Situational Rider Conversation Engine.
 *
 * Key upgrades over simple scripted banter:
 *   1. Proper `speakingUntil` lock — never drops `activePriority` while a clip
 *      is still playing, so routine events cannot cut each other off mid-sentence.
 *   2. Per-event Fisher-Yates shuffle-bags + global ring buffer (last 14
 *      exchanges) so players hear every variation before anything repeats.
 *   3. Live `RideContext` awareness — calm/weather/night/wrong-way/traffic/drone
 *      conversations ONLY play when that exact situation is happening right now
 *      (never arguing with nonexistent drones!).
 *   4. Three distinct speakers: `rider` (EN/NE/HI male/female), `crew` (pit-crew
 *      radio spotter), and `enemy` (strictly when drones are active).
 */

export type { RiderVoice, VoiceLanguage };
export type BanterSpeaker = 'rider' | 'crew' | 'enemy';
export type EnemyActor = 'enemy_m' | 'enemy_f';
export type VoiceActor = 'rider_f' | 'rider_m' | 'crew' | EnemyActor;
export type VoiceMood = 'urgent' | 'excited' | 'happy' | 'pain' | 'normal';

export type BanterEvent =
  | 'start'
  | 'collision_warn'
  | 'dodge_relief'
  | 'hit'
  | 'recovery'
  | 'crash'
  | 'zap'
  | 'jump'
  | 'airborne'
  | 'landing'
  | 'stunt'
  | 'near_miss'
  | 'powerup'
  | 'mega_powerup'
  | 'checkpoint_dance'
  | 'level_up'
  | 'overtake'
  | 'combo_streak'
  | 'vehicle_down'
  | 'drone_down'
  | 'low_health'
  | 'speed_150'
  | 'speed_200'
  | 'speed_250'
  | 'ctx_rain'
  | 'ctx_snow'
  | 'ctx_night'
  | 'ctx_wrong_way'
  | 'ctx_heavy_traffic'
  | 'ctx_calm'
  | 'drone_banter';

export interface RideContext {
  speedKmh: number;
  combo: number;
  wrongWay: boolean;
  weather: WeatherId;
  mood: TimeMood;
  biome?: BiomeId;
  dronesActive: number;
  trafficCloseCount: number;
  healthPct: number;
}

export interface VoiceLine {
  id: string;
  speaker: BanterSpeaker;
  text: string;
  ne?: string;
  hi?: string;
  mood?: VoiceMood;
  actor?: EnemyActor | 'crew';
}

interface RawExchange {
  id: string;
  lines: string[];
}

interface RawData {
  lines: VoiceLine[];
  exchanges: Record<BanterEvent, RawExchange[]>;
}

const DATA = raw as unknown as RawData;
const LINE_MAP = new Map<string, VoiceLine>(DATA.lines.map(l => [l.id, l]));
const EVENTS = Object.keys(DATA.exchanges) as BanterEvent[];

export function getLine(id: string): VoiceLine | undefined {
  return LINE_MAP.get(id);
}

export function getLineText(line: VoiceLine, voiceLang: VoiceLanguage = 'en'): string {
  if (line.speaker !== 'rider') return line.text;
  if (voiceLang === 'ne' && line.ne) return line.ne;
  if (voiceLang === 'hi' && line.hi) return line.hi;
  return line.text;
}

export function getExchanges(event: BanterEvent): readonly RawExchange[] {
  return DATA.exchanges[event] ?? [];
}

export function getClipId(line: VoiceLine, riderVoice: RiderVoice, voiceLang: VoiceLanguage = 'en'): string {
  if (line.speaker === 'rider') {
    const lang: VoiceLanguage = voiceLang === 'ne' || voiceLang === 'hi' ? voiceLang : 'en';
    return `${lang}/${line.id}_${riderVoice === 'male' ? 'm' : 'f'}`;
  }
  return `en/${line.id}`;
}

export function getVoiceActor(line: VoiceLine, riderVoice: RiderVoice): VoiceActor {
  if (line.speaker === 'rider') return riderVoice === 'male' ? 'rider_m' : 'rider_f';
  if (line.speaker === 'crew' || line.actor === 'crew') return 'crew';
  return line.actor === 'enemy_f' ? 'enemy_f' : 'enemy_m';
}

export function getAllClipIds(langs: readonly VoiceLanguage[] = ['en', 'ne', 'hi']): string[] {
  const ids: string[] = [];
  for (const line of DATA.lines) {
    if (line.speaker === 'rider') {
      for (const lang of langs) {
        if (lang === 'en' || (lang === 'ne' && line.ne) || (lang === 'hi' && line.hi)) {
          ids.push(`${lang}/${line.id}_f`, `${lang}/${line.id}_m`);
        }
      }
    } else {
      ids.push(`en/${line.id}`);
    }
  }
  return ids;
}

export function getBanterEvents(): BanterEvent[] {
  return EVENTS;
}

/**
 * Only truly urgent events (`crash`, `collision_warn`, `level_up`,
 * `checkpoint_dance`) have priority >= 8 and may interrupt active speech.
 */
export const INTERRUPT_MIN_PRIORITY = 8;

export const BANTER_PRIORITY: Record<BanterEvent, number> = {
  crash: 10,
  collision_warn: 9,
  checkpoint_dance: 8,
  level_up: 8,
  start: 7,
  zap: 6,
  hit: 6,
  low_health: 6,
  dodge_relief: 5,
  recovery: 5,
  mega_powerup: 5,
  near_miss: 5,
  jump: 5,
  landing: 4,
  stunt: 4,
  airborne: 4,
  combo_streak: 4,
  drone_down: 4,
  vehicle_down: 4,
  speed_250: 4,
  speed_200: 4,
  speed_150: 4,
  powerup: 3,
  overtake: 2,
  drone_banter: 2,
  ctx_wrong_way: 2,
  ctx_heavy_traffic: 2,
  ctx_rain: 1,
  ctx_snow: 1,
  ctx_night: 1,
  ctx_calm: 1
};

export const BANTER_COOLDOWN_SEC: Record<BanterEvent, number> = {
  start: 999,
  collision_warn: 12,
  dodge_relief: 10,
  hit: 8,
  recovery: 12,
  crash: 4,
  zap: 9,
  jump: 8,
  airborne: 9,
  landing: 8,
  stunt: 12,
  near_miss: 9,
  powerup: 11,
  mega_powerup: 8,
  checkpoint_dance: 4,
  level_up: 3,
  overtake: 16,
  combo_streak: 14,
  vehicle_down: 10,
  drone_down: 8,
  low_health: 22,
  speed_150: 999,
  speed_200: 999,
  speed_250: 999,
  ctx_rain: 32,
  ctx_snow: 32,
  ctx_night: 36,
  ctx_wrong_way: 24,
  ctx_heavy_traffic: 22,
  ctx_calm: 24,
  drone_banter: 18
};

/** Select a natural conversational event matching the live ride context. */
export function pickContextualEvent(ctx: RideContext): BanterEvent {
  if (ctx.dronesActive > 0) return 'drone_banter';
  if (ctx.wrongWay) return 'ctx_wrong_way';
  if (ctx.weather === 'rain') return 'ctx_rain';
  if (ctx.weather === 'snow') return 'ctx_snow';
  if (ctx.trafficCloseCount >= 3) return 'ctx_heavy_traffic';
  if (ctx.mood === 'night') return 'ctx_night';
  return 'ctx_calm';
}

interface QueuedCue {
  lineId: string;
  gapAfter: number;
}

export interface BanterDirectorOptions {
  rng?: () => number;
}

const RECENT_HISTORY_LIMIT = 14;

export class BanterDirector {
  private rng: () => number;
  private now = 0;
  private queue: QueuedCue[] = [];
  private exchangeId = '';
  private activePriority = 0;
  private speakingUntil = 0;
  private nextAt = 0;
  private cooldownUntil = new Map<BanterEvent, number>();
  private bags = new Map<BanterEvent, number[]>();
  private recentIds: string[] = [];
  private contextAt = 13;
  private contextDelayMin = 13;
  private contextDelaySpread = 6;
  private interruptPending = false;

  constructor(opts: BanterDirectorOptions = {}) {
    this.rng = opts.rng ?? Math.random;
  }

  public reset(startDelay = 0): void {
    this.now = 0;
    this.queue = [];
    this.exchangeId = '';
    this.activePriority = 0;
    this.speakingUntil = 0;
    this.nextAt = 0;
    this.interruptPending = false;
    this.cooldownUntil.clear();
    this.bags.clear();
    this.recentIds = [];
    this.contextAt = startDelay + this.contextDelayMin + this.rng() * this.contextDelaySpread;
  }

  public isBusy(): boolean {
    return this.queue.length > 0 || this.now < this.speakingUntil;
  }

  public consumeInterrupt(): boolean {
    const val = this.interruptPending;
    this.interruptPending = false;
    return val;
  }

  private drawFromBag(event: BanterEvent): RawExchange {
    const pool = DATA.exchanges[event];
    let bag = this.bags.get(event);
    if (!bag || bag.length === 0) {
      bag = Array.from({ length: pool.length }, (_, i) => i);
      // Fisher-Yates shuffle
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      this.bags.set(event, bag);
    }
    // Prefer an exchange not in the global recent-history ring buffer
    let pickPos = -1;
    for (let i = 0; i < bag.length; i++) {
      if (!this.recentIds.includes(pool[bag[i]].id)) {
        pickPos = i;
        break;
      }
    }
    const idx = pickPos >= 0 ? bag.splice(pickPos, 1)[0] : bag.shift()!;
    return pool[idx];
  }

  private recordRecent(exId: string): void {
    this.recentIds.push(exId);
    if (this.recentIds.length > RECENT_HISTORY_LIMIT) this.recentIds.shift();
  }

  /**
   * Queue an exchange for `event`. Routine events never interrupt an active
   * line (even after `queue.shift()` while audio is still playing!). Only
   * urgent events (`prio >= INTERRUPT_MIN_PRIORITY` and `prio > activePriority`)
   * may cut through.
   */
  public trigger(event: BanterEvent, startDelay = 0.05): boolean {
    const pool = DATA.exchanges[event];
    if (!pool || pool.length === 0) return false;
    if (this.now < (this.cooldownUntil.get(event) ?? 0)) return false;

    const prio = BANTER_PRIORITY[event] ?? 1;
    const currentlyBusy = this.isBusy();
    let interrupted = false;

    if (currentlyBusy) {
      const canInterrupt = prio >= INTERRUPT_MIN_PRIORITY && prio > this.activePriority;
      if (!canInterrupt) return false;
      interrupted = true;
    }

    const ex = this.drawFromBag(event);
    this.recordRecent(ex.id);
    this.queue = ex.lines.map((lineId, i) => ({
      lineId,
      gapAfter: i < ex.lines.length - 1 ? 0.34 : 0
    }));
    this.exchangeId = ex.id;
    this.activePriority = prio;
    this.speakingUntil = this.now;
    this.nextAt = this.now + Math.max(0, startDelay);
    this.cooldownUntil.set(event, this.now + (BANTER_COOLDOWN_SEC[event] ?? 10));
    if (interrupted) this.interruptPending = true;
    return true;
  }

  /**
   * Advance the director. If `ctx` is supplied, idle stretches automatically
   * pick a matching situational conversation (`ctx_rain`, `ctx_wrong_way`,
   * `drone_banter` only when drones exist, etc.).
   */
  public update(
    dt: number,
    canPlay: boolean,
    onPlay: (lineId: string, exchangeId: string) => number | null,
    ctx?: RideContext
  ): void {
    this.now += Math.max(0, dt);

    // Clear activePriority only once the last spoken clip has ACTUALLY finished!
    if (this.queue.length === 0 && this.activePriority > 0 && this.now >= this.speakingUntil) {
      this.finishExchange(this.now);
    }

    if (!canPlay) return;

    if (this.queue.length === 0 && this.now >= this.speakingUntil && this.now >= this.contextAt) {
      const ev: BanterEvent = ctx ? pickContextualEvent(ctx) : 'ctx_calm';
      if (!this.trigger(ev, 0) && ev !== 'ctx_calm') {
        this.trigger('ctx_calm', 0);
      }
      if (this.queue.length === 0) {
        this.contextAt = this.now + 6;
      }
    }

    if (this.queue.length === 0 || this.now < this.nextAt) return;

    const cue = this.queue[0];
    const dur = onPlay(cue.lineId, this.exchangeId);
    if (dur === null) {
      this.queue.shift();
      if (this.queue.length === 0) {
        this.speakingUntil = this.now;
        this.finishExchange(this.now);
      } else {
        this.nextAt = this.now + 0.18;
      }
      return;
    }

    const played = Math.max(0.2, dur);
    this.queue.shift();
    this.speakingUntil = Math.max(this.speakingUntil, this.now + played);
    if (this.queue.length > 0) {
      this.nextAt = this.now + played + cue.gapAfter;
    }
  }

  private finishExchange(at: number): void {
    this.queue = [];
    this.exchangeId = '';
    this.activePriority = 0;
    this.nextAt = 0;
    this.contextAt = at + this.contextDelayMin + this.rng() * this.contextDelaySpread;
  }

  public timeNow(): number {
    return this.now;
  }
}
