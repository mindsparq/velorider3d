import type { PlayerSave, UserSettings } from './types';
import { QUALITY_PRESETS, detectInitialQualityTier } from './quality';

export const SAVE_STORAGE_KEY = 'velorider3d.save.v1';

export function createDefaultSettings(): UserSettings {
  const tier = typeof document !== 'undefined' ? detectInitialQualityTier() : 'low';
  const preset = QUALITY_PRESETS[tier];
  return {
    quality: tier,
    resScale: preset.resScale,
    adaptiveDpr: true,
    liveMirror: preset.liveMirror,
    fpsCap: 60,
    cameraLeanPercent: 0.7,
    cameraElevation: 0.6,
    fov: 76,
    fovWarpPercent: 0.85,
    cameraMode: 'first',
    screenShakePercent: 0.65,
    speedUnit: 'kmh',
    highContrast: false,
    colorblindCues: false,
    touchControls: 'auto',
    steerMode: 'touch',
    tiltSensitivity: 1,
    masterVolume: 0.8,
    engineVolume: 0.7,
    sfxVolume: 0.85,
    musicVolume: 0.55,
    riderVoice: 'female',
    voiceEnabled: true,
    voiceVolume: 0.9,
    voiceLang: 'en',
    muted: false,
    lang: 'en',
    showFps: true
  };
}

export function createDefaultSave(): PlayerSave {
  return {
    version: 1,
    cash: 1200,
    selectedBikeId: 'zipper-125',
    ownedBikes: ['zipper-125'],
    ownedPaints: ['ember-orange', 'slate-silver'],
    ownedGloves: ['carbon-black'],
    bikeProgress: {
      'zipper-125': {
        powerLvl: 0,
        handlingLvl: 0,
        brakingLvl: 0,
        paintId: 'ember-orange',
        gloveId: 'carbon-black'
      }
    },
    missionStars: {},
    bestEndlessScore: 0,
    bestEndlessDistM: 0,
    bestTimeTrialDistM: 0,
    bestPursuitTimeSec: 0,
    pbGhost: [],
    totalOvertakes: 0,
    totalDistanceKm: 0,
    bestRiotScore: 0,
    blasterLevel: 0,
    riderLevel: 1,
    riderXp: 0,
    settings: createDefaultSettings(),
    lastRaceConfig: {
      mode: 'endless',
      biome: 'highway',
      mood: 'sunset',
      weather: 'dry',
      trafficDir: 'twoway'
    }
  };
}

export function sanitizeSave(raw: unknown): PlayerSave {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<PlayerSave>;
  return {
    ...def,
    cash: Number.isFinite(r.cash) ? Math.max(0, Math.floor(r.cash!)) : def.cash,
    selectedBikeId: typeof r.selectedBikeId === 'string' ? r.selectedBikeId : def.selectedBikeId,
    ownedBikes: Array.isArray(r.ownedBikes) && r.ownedBikes.length ? [...new Set(['zipper-125', ...r.ownedBikes])] : def.ownedBikes,
    ownedPaints: Array.isArray(r.ownedPaints) && r.ownedPaints.length ? [...new Set(['ember-orange', ...r.ownedPaints])] : def.ownedPaints,
    ownedGloves: Array.isArray(r.ownedGloves) && r.ownedGloves.length ? [...new Set(['carbon-black', ...r.ownedGloves])] : def.ownedGloves,
    bikeProgress: r.bikeProgress && typeof r.bikeProgress === 'object' ? { ...def.bikeProgress, ...r.bikeProgress } : def.bikeProgress,
    missionStars: r.missionStars && typeof r.missionStars === 'object' ? r.missionStars : {},
    bestEndlessScore: Number.isFinite(r.bestEndlessScore) ? Math.max(0, r.bestEndlessScore!) : 0,
    bestEndlessDistM: Number.isFinite(r.bestEndlessDistM) ? Math.max(0, r.bestEndlessDistM!) : 0,
    bestTimeTrialDistM: Number.isFinite(r.bestTimeTrialDistM) ? Math.max(0, r.bestTimeTrialDistM!) : 0,
    bestPursuitTimeSec: Number.isFinite(r.bestPursuitTimeSec) ? Math.max(0, r.bestPursuitTimeSec!) : 0,
    pbGhost: Array.isArray(r.pbGhost) ? r.pbGhost.slice(0, 600) : [],
    totalOvertakes: Number.isFinite(r.totalOvertakes) ? Math.max(0, Math.floor(r.totalOvertakes!)) : 0,
    totalDistanceKm: Number.isFinite(r.totalDistanceKm) ? Math.max(0, r.totalDistanceKm!) : 0,
    bestRiotScore: Number.isFinite(r.bestRiotScore) ? Math.max(0, Math.floor(r.bestRiotScore!)) : 0,
    blasterLevel: Number.isFinite(r.blasterLevel) ? Math.max(0, Math.min(5, Math.floor(r.blasterLevel!))) : 0,
    riderLevel: Number.isFinite(r.riderLevel) ? Math.max(1, Math.floor(r.riderLevel!)) : 1,
    riderXp: Number.isFinite(r.riderXp) ? Math.max(0, Math.floor(r.riderXp!)) : 0,
    settings: {
      ...def.settings,
      ...(r.settings && typeof r.settings === 'object' ? r.settings : {}),
      cameraMode: r.settings && ['first', 'third', 'cinematic'].includes((r.settings as { cameraMode?: string }).cameraMode ?? '')
        ? (r.settings as { cameraMode: UserSettings['cameraMode'] }).cameraMode
        : def.settings.cameraMode,
      steerMode: r.settings && ['touch', 'buttons', 'tilt'].includes((r.settings as { steerMode?: string }).steerMode ?? '')
        ? (r.settings as { steerMode: UserSettings['steerMode'] }).steerMode
        : def.settings.steerMode,
      tiltSensitivity: r.settings && Number.isFinite((r.settings as { tiltSensitivity?: number }).tiltSensitivity)
        ? Math.max(0.3, Math.min(2.5, (r.settings as { tiltSensitivity: number }).tiltSensitivity))
        : def.settings.tiltSensitivity,
      cameraElevation: r.settings && Number.isFinite((r.settings as { cameraElevation?: number }).cameraElevation)
        ? Math.max(0, Math.min(1, (r.settings as { cameraElevation: number }).cameraElevation))
        : def.settings.cameraElevation,
      musicVolume: r.settings && Number.isFinite((r.settings as { musicVolume?: number }).musicVolume)
        ? Math.max(0, Math.min(1, (r.settings as { musicVolume: number }).musicVolume))
        : def.settings.musicVolume,
      riderVoice: r.settings && (r.settings as { riderVoice?: string }).riderVoice === 'male' ? 'male' : 'female',
      voiceEnabled: r.settings && typeof (r.settings as { voiceEnabled?: boolean }).voiceEnabled === 'boolean'
        ? (r.settings as { voiceEnabled: boolean }).voiceEnabled
        : def.settings.voiceEnabled,
      voiceVolume: r.settings && Number.isFinite((r.settings as { voiceVolume?: number }).voiceVolume)
        ? Math.max(0, Math.min(1, (r.settings as { voiceVolume: number }).voiceVolume))
        : def.settings.voiceVolume,
      voiceLang: r.settings && ['en', 'ne', 'hi'].includes((r.settings as { voiceLang?: string }).voiceLang ?? '')
        ? (r.settings as { voiceLang: UserSettings['voiceLang'] }).voiceLang
        : def.settings.voiceLang
    },
    lastRaceConfig: {
      ...def.lastRaceConfig,
      ...(r.lastRaceConfig && typeof r.lastRaceConfig === 'object' ? r.lastRaceConfig : {})
    }
  };
}

export function loadSave(): PlayerSave {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    return sanitizeSave(JSON.parse(raw));
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: PlayerSave): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Storage full or unavailable
  }
}

export function exportSaveJson(save: PlayerSave): string {
  return JSON.stringify(save, null, 2);
}

export function importSaveJson(jsonText: string): PlayerSave {
  const parsed = JSON.parse(jsonText);
  return sanitizeSave(parsed);
}

/** XP required to advance from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
  return Math.max(1, Math.floor(level)) * 250;
}

/** Award XP to the rider, advancing one or more levels when thresholds are crossed. */
export function awardRiderXp(
  save: PlayerSave,
  xpGain: number
): { leveledUp: boolean; newLevel: number; xpToNext: number } {
  const gain = Math.max(0, Math.floor(xpGain));
  let level = Math.max(1, Math.floor(save.riderLevel ?? 1));
  let xp = Math.max(0, Math.floor(save.riderXp ?? 0)) + gain;
  let leveledUp = false;
  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
    leveledUp = true;
  }
  save.riderLevel = level;
  save.riderXp = xp;
  return { leveledUp, newLevel: level, xpToNext: xpForNextLevel(level) - xp };
}
