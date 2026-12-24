import raw from './banter-data.json';
import type { RiderVoice } from '../core/types';

/**
 * Rider vs. enemy voice banter (shouting, laughing, arguing and silly taunts).
 * Pure data + scheduling so it can be unit-tested; ProceduralAudio plays the
 * bundled MP3 clips in either a female or male rider voice.
 */

export type { RiderVoice };
export type BanterSpeaker = 'rider' | 'enemy';
export type EnemyActor = 'enemy_m' | 'enemy_f';
export type VoiceActor = 'rider_f' | 'rider_m' | EnemyActor;

export type BanterEvent =
  | 'start'
  | 'vehicle_down'
  | 'drone_down'
  | 'zap'
  | 'hit'
  | 'near_miss'
  | 'jump'
  | 'powerup'
  | 'overtake'
  | 'low_health'
  | 'ambient';

export interface VoiceLine {
  id: string;
  speaker: BanterSpeaker;
  text: string;
  actor?: EnemyActor;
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

export function getExchanges(event: BanterEvent): readonly RawExchange[] {
  return DATA.exchanges[event] ?? [];
}

/** Clip file key for a line: rider lines have both `_f` and `_m` recordings. */
export function getClipId(line: VoiceLine, riderVoice: RiderVoice): string {
  if (line.speaker === 'rider') return `${line.id}_${riderVoice === 'male' ? 'm' : 'f'}`;
  return line.id;
}

export function getVoiceActor(line: VoiceLine, riderVoice: RiderVoice): VoiceActor {
  if (line.speaker === 'rider') return riderVoice === 'male' ? 'rider_m' : 'rider_f';
  return line.actor === 'enemy_f' ? 'enemy_f' : 'enemy_m';
}

/** Every MP3 clip that should exist under public/audio/voice/. */
export function getAllClipIds(): string[] {
  const ids: string[] = [];
  for (const line of DATA.lines) {
    if (line.speaker === 'rider') ids.push(`${line.id}_f`, `${line.id}_m`);
    else ids.push(line.id);
  }
  return ids;
}

export function getBanterEvents(): BanterEvent[] {
  return EVENTS;
}

export const BANTER_PRIORITY: Record<BanterEvent, number> = {
  start: 9,
  zap: 7,
  hit: 6,
  low_health: 6,
  vehicle_down: 5,
  drone_down: 5,
  jump: 4,
  powerup: 4,
  near_miss: 4,
  overtake: 3,
  ambient: 1
};

export const BANTER_COOLDOWN_SEC: Record<BanterEvent, number> = {
  start: 60,
  vehicle_down: 6,
  drone_down: 5,
  zap: 6,
  hit: 7,
  near_miss: 6,
  jump: 6,
  powerup: 7,
  overtake: 9,
  low_health: 15,
  ambient: 0
};

interface QueuedCue {
  lineId: string;
  gapAfter: number;
}

export interface BanterDirectorOptions {
  rng?: () => number;
}

/**
 * Schedules exchanges (one or more lines). Lines are chained using the actual
 * clip duration returned by onPlay so characters never talk over each other.
 * Higher-priority events interrupt ambient banter; ambient arguments fill quiet
 * stretches of the ride.
 */
export class BanterDirector {
  private rng: () => number;
  private now = 0;
  private queue: QueuedCue[] = [];
  private exchangeId = '';
  private activePriority = 0;
  private nextAt = 0;
  private cooldownUntil = new Map<BanterEvent, number>();
  private lastExchange = new Map<BanterEvent, string>();
  private ambientAt = 10;
  private ambientDelayMin = 10;
  private ambientDelaySpread = 6;

  constructor(opts: BanterDirectorOptions = {}) {
    this.rng = opts.rng ?? Math.random;
  }

  public reset(startDelay = 0): void {
    this.now = 0;
    this.queue = [];
    this.exchangeId = '';
    this.activePriority = 0;
    this.nextAt = 0;
    this.cooldownUntil.clear();
    this.lastExchange.clear();
    this.ambientAt = startDelay + this.ambientDelayMin + this.rng() * this.ambientDelaySpread;
  }

  public isBusy(): boolean {
    return this.queue.length > 0;
  }

  /** Queue an exchange for the given event. Returns false if on cooldown or outranked. */
  public trigger(event: BanterEvent, startDelay = 0.05): boolean {
    const pool = DATA.exchanges[event];
    if (!pool || pool.length === 0) return false;
    if (this.now < (this.cooldownUntil.get(event) ?? 0)) return false;
    const prio = BANTER_PRIORITY[event] ?? 1;
    if (this.queue.length > 0 && prio <= this.activePriority) return false;

    let idx = Math.floor(this.rng() * pool.length);
    if (idx >= pool.length) idx = pool.length - 1;
    if (pool.length > 1 && pool[idx].id === this.lastExchange.get(event)) {
      idx = (idx + 1) % pool.length;
    }
    const ex = pool[idx];
    this.queue = ex.lines.map((lineId, i) => ({
      lineId,
      gapAfter: i < ex.lines.length - 1 ? 0.18 : 0
    }));
    this.exchangeId = ex.id;
    this.lastExchange.set(event, ex.id);
    this.activePriority = prio;
    this.nextAt = this.now + Math.max(0, startDelay);
    this.cooldownUntil.set(event, this.now + (BANTER_COOLDOWN_SEC[event] ?? 4));
    return true;
  }

  /**
   * Advance the director. `onPlay` plays a line and returns its duration in
   * seconds (or null when the clip could not be played).
   */
  public update(
    dt: number,
    canPlay: boolean,
    onPlay: (lineId: string, exchangeId: string) => number | null
  ): void {
    this.now += Math.max(0, dt);
    if (!canPlay) return;

    if (this.queue.length === 0) {
      if (this.now < this.ambientAt) return;
      if (!this.trigger('ambient', 0)) return;
    }
    if (this.now < this.nextAt) return;

    const cue = this.queue[0];
    const dur = onPlay(cue.lineId, this.exchangeId);
    if (dur === null) {
      // A missing clip should never stall the queue.
      this.queue.shift();
      if (this.queue.length === 0) this.finishExchange(this.now);
      else this.nextAt = this.now + 0.2;
      return;
    }
    const played = Math.max(0.1, dur);
    this.queue.shift();
    if (this.queue.length === 0) {
      this.finishExchange(this.now + played);
    } else {
      this.nextAt = this.now + played + cue.gapAfter;
    }
  }

  private finishExchange(at: number): void {
    this.queue = [];
    this.exchangeId = '';
    this.activePriority = 0;
    this.nextAt = 0;
    this.ambientAt = at + this.ambientDelayMin + this.rng() * this.ambientDelaySpread;
  }

  public timeNow(): number {
    return this.now;
  }
}
