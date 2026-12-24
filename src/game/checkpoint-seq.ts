import type { CheckpointRank } from '../core/types';

/**
 * Deterministic Checkpoint Pit-Stop Cinematic state machine.
 *
 * When the rider hits a checkpoint zone, the bike smoothly stops inside the
 * glowing Power Bay, leans onto its side stand, the 3D skinned rider dismounts,
 * walks to the Mega Power Core pedestal, grabs the power core (triggering a
 * golden burst, S/A/B time rating bonus, XP award, and happy voice), performs a
 * lively 3D victory dance, and athletically remounts to launch back into action.
 *
 * Pure TypeScript (no THREE.js / DOM) so it can be unit-tested in Node.
 */

export type CheckpointPhase =
  | 'inactive'
  | 'stop'
  | 'dismount'
  | 'walk_grab'
  | 'happy_dance'
  | 'remount';

export interface TimeRatingResult {
  rank: CheckpointRank;
  timeBonusSec: number;
  xpBonus: number;
  cashBonus: number;
}

export const CHECKPOINT_DURATIONS: Record<Exclude<CheckpointPhase, 'inactive'>, number> = {
  stop: 0.55,
  dismount: 0.60,
  walk_grab: 0.65,
  happy_dance: 1.25,
  remount: 0.60
};

export function computeTimeRating(avgSpeedKmh: number, timeRemainingSec: number): TimeRatingResult {
  if (avgSpeedKmh >= 135 || timeRemainingSec >= 24) {
    return { rank: 'S', timeBonusSec: 15, xpBonus: 180, cashBonus: 200 };
  }
  if (avgSpeedKmh >= 95 || timeRemainingSec >= 12) {
    return { rank: 'A', timeBonusSec: 10, xpBonus: 120, cashBonus: 120 };
  }
  return { rank: 'B', timeBonusSec: 6, xpBonus: 80, cashBonus: 75 };
}

export interface CheckpointStepOutput {
  active: boolean;
  phase: CheckpointPhase;
  /** 0..1 progress within the current phase. */
  phaseT: number;
  /** 0..1 progress across the whole cinematic. */
  overallT: number;
  /** True on the exact tick the rider grabs the Mega Power Core. */
  powerGrabbed: boolean;
  /** True on the exact tick the cinematic finishes (normally or skipped). */
  finished: boolean;
  /** Bike kickstand tilt angle in radians (negative tilts slightly left). */
  bikeKickstandLean: number;
  /** Bike forward speed multiplier (1 -> 0 during stop, 0 while parked, 0 -> 1 on remount). */
  speedScale: number;
  /** Local rider offset relative to bike root during dismount/walk/dance/remount. */
  riderOffsetX: number;
  riderOffsetZ: number;
  riderYaw: number;
  /** Camera orbit blend 0 (normal race view) -> 1 (3/4 showcase view). */
  camBlend: number;
  rank: CheckpointRank;
  timeBonusSec: number;
  xpBonus: number;
  cashBonus: number;
}

const PHASE_ORDER: Exclude<CheckpointPhase, 'inactive'>[] = [
  'stop',
  'dismount',
  'walk_grab',
  'happy_dance',
  'remount'
];

const TOTAL_DUR = PHASE_ORDER.reduce((acc, p) => acc + CHECKPOINT_DURATIONS[p], 0);

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export class CheckpointSequence {
  private phase: CheckpointPhase = 'inactive';
  private elapsed = 0;
  private phaseElapsed = 0;
  private powerDelivered = false;
  private rating: TimeRatingResult = { rank: 'A', timeBonusSec: 10, xpBonus: 120, cashBonus: 120 };
  public checkpointS = 0;
  public checkpointX = 0;

  public isActive(): boolean {
    return this.phase !== 'inactive';
  }

  public getPhase(): CheckpointPhase {
    return this.phase;
  }

  public getRating(): TimeRatingResult {
    return this.rating;
  }

  public trigger(s: number, x: number, avgSpeedKmh: number, timeRemainingSec: number): void {
    this.checkpointS = s;
    this.checkpointX = x;
    this.rating = computeTimeRating(avgSpeedKmh, timeRemainingSec);
    this.phase = 'stop';
    this.elapsed = 0;
    this.phaseElapsed = 0;
    this.powerDelivered = false;
  }

  public reset(): void {
    this.phase = 'inactive';
    this.elapsed = 0;
    this.phaseElapsed = 0;
    this.powerDelivered = false;
  }

  /** Skip directly to completion, ensuring the power core reward is still granted once. */
  public skip(): { powerGrabbed: boolean; finished: boolean; rating: TimeRatingResult } {
    if (this.phase === 'inactive') {
      return { powerGrabbed: false, finished: false, rating: this.rating };
    }
    const powerGrabbed = !this.powerDelivered;
    this.powerDelivered = true;
    this.phase = 'inactive';
    this.elapsed = 0;
    this.phaseElapsed = 0;
    return { powerGrabbed, finished: true, rating: this.rating };
  }

  public update(dt: number): CheckpointStepOutput {
    if (this.phase === 'inactive') {
      return {
        active: false,
        phase: 'inactive',
        phaseT: 0,
        overallT: 0,
        powerGrabbed: false,
        finished: false,
        bikeKickstandLean: 0,
        speedScale: 1,
        riderOffsetX: 0,
        riderOffsetZ: 0,
        riderYaw: 0,
        camBlend: 0,
        rank: this.rating.rank,
        timeBonusSec: this.rating.timeBonusSec,
        xpBonus: this.rating.xpBonus,
        cashBonus: this.rating.cashBonus
      };
    }

    const step = Math.max(0, dt);
    this.elapsed += step;
    this.phaseElapsed += step;

    let powerGrabbed = false;
    let finished = false;

    // Advance across phase boundaries deterministically even for large dt
    let curPhase: CheckpointPhase = this.phase;
    while (curPhase !== ('inactive' as CheckpointPhase)) {
      const activePhase = curPhase as Exclude<CheckpointPhase, 'inactive'>;
      const dur = CHECKPOINT_DURATIONS[activePhase];
      if (this.phaseElapsed < dur) break;
      this.phaseElapsed -= dur;
      const idx = PHASE_ORDER.indexOf(activePhase);
      if (activePhase === 'walk_grab' && !this.powerDelivered) {
        powerGrabbed = true;
        this.powerDelivered = true;
      }
      if (idx + 1 >= PHASE_ORDER.length) {
        curPhase = 'inactive';
        finished = true;
        break;
      }
      curPhase = PHASE_ORDER[idx + 1];
    }
    this.phase = curPhase;

    // Trigger power grab right as the rider reaches the pedestal (70% into walk_grab)
    if (this.phase === 'walk_grab' && !this.powerDelivered && this.phaseElapsed >= CHECKPOINT_DURATIONS.walk_grab * 0.7) {
      powerGrabbed = true;
      this.powerDelivered = true;
    }

    if (this.phase === 'inactive') {
      return {
        active: false,
        phase: 'inactive',
        phaseT: 1,
        overallT: 1,
        powerGrabbed,
        finished: true,
        bikeKickstandLean: 0,
        speedScale: 1,
        riderOffsetX: 0,
        riderOffsetZ: 0,
        riderYaw: 0,
        camBlend: 0,
        rank: this.rating.rank,
        timeBonusSec: this.rating.timeBonusSec,
        xpBonus: this.rating.xpBonus,
        cashBonus: this.rating.cashBonus
      };
    }

    const dur = CHECKPOINT_DURATIONS[this.phase];
    const phaseT = Math.max(0, Math.min(1, this.phaseElapsed / dur));
    const sm = smoothstep(phaseT);

    let bikeKickstandLean = -0.14; // ~8 deg on side stand while parked
    let speedScale = 0;
    let riderOffsetX = 0;
    let riderOffsetZ = 0;
    let riderYaw = 0;
    let camBlend = 1;

    switch (this.phase) {
      case 'stop':
        speedScale = 1 - sm;
        bikeKickstandLean = -0.14 * sm;
        camBlend = sm;
        break;
      case 'dismount':
        riderOffsetX = -0.78 * sm;
        riderOffsetZ = 0.25 * sm;
        riderYaw = -0.35 * sm;
        break;
      case 'walk_grab':
        riderOffsetX = -0.78 - 0.85 * Math.min(1, sm * 1.15);
        riderOffsetZ = 0.25 - 0.65 * Math.min(1, sm * 1.15);
        riderYaw = -0.55;
        break;
      case 'happy_dance':
        riderOffsetX = -1.63;
        riderOffsetZ = -0.40;
        // Joyful turn toward camera + subtle groove rotation
        riderYaw = -0.55 + Math.sin(phaseT * Math.PI * 2) * 0.25 + (phaseT > 0.3 && phaseT < 0.7 ? smoothstep((phaseT - 0.3) / 0.4) * Math.PI * 2 : 0);
        break;
      case 'remount':
        riderOffsetX = -1.63 * (1 - sm);
        riderOffsetZ = -0.40 * (1 - sm);
        riderYaw = -0.55 * (1 - sm);
        bikeKickstandLean = -0.14 * (1 - sm);
        speedScale = sm * 0.6;
        camBlend = 1 - sm;
        break;
    }

    return {
      active: true,
      phase: this.phase,
      phaseT,
      overallT: Math.max(0, Math.min(1, this.elapsed / TOTAL_DUR)),
      powerGrabbed,
      finished,
      bikeKickstandLean,
      speedScale,
      riderOffsetX,
      riderOffsetZ,
      riderYaw,
      camBlend,
      rank: this.rating.rank,
      timeBonusSec: this.rating.timeBonusSec,
      xpBonus: this.rating.xpBonus,
      cashBonus: this.rating.cashBonus
    };
  }
}
