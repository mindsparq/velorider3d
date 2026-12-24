export type QualityTier = 'low' | 'medium' | 'high';
export type BiomeId = 'highway' | 'desert' | 'city' | 'winter';
export type TimeMood = 'morning' | 'sunset' | 'night';
export type WeatherId = 'dry' | 'rain' | 'snow';
export type GameMode = 'career' | 'endless' | 'riot' | 'timetrial' | 'freeride' | 'pursuit';
export type TrafficDir = 'oneway' | 'twoway';
export type EngineProfile = 'single' | 'ptwin' | 'vtwin' | 'inline4';
export type CockpitStyle = 'scooter' | 'naked' | 'cruiser' | 'sport' | 'adventure';
export type SpeedUnit = 'kmh' | 'mph';
export type Language = 'en' | 'ne';
export type CameraMode = 'first' | 'third' | 'cinematic';
export type RiderVoice = 'female' | 'male';
export type VoiceLanguage = 'en' | 'ne' | 'hi';
export type CheckpointRank = 'S' | 'A' | 'B';
export type AppScreen = 'garage' | 'career' | 'modes' | 'race' | 'results';

export interface StatTriple {
  power: number;
  handling: number;
  braking: number;
}

export interface BikeDef {
  id: string;
  tier: 1 | 2 | 3 | 4;
  name: string;
  styleLabel: string;
  engineProfile: EngineProfile;
  cockpitStyle: CockpitStyle;
  base: StatTriple;
  max: StatTriple;
  price: number;
  defaultPaint: string;
  perk: string;
}

export interface SwatchDef {
  id: string;
  name: string;
  hex: string;
  accent?: string;
  price: number;
}

export type MissionGoalType =
  | 'overtake'
  | 'distance'
  | 'score'
  | 'speed_sustain'
  | 'wrong_way'
  | 'wheelie'
  | 'pursuit'
  | 'coins'
  | 'drones'
  | 'stunts';

export interface MissionDef {
  id: string;
  index: number;
  chapter: 1 | 2 | 3 | 4 | 5;
  title: string;
  biome: BiomeId;
  mood: TimeMood;
  weather: WeatherId;
  trafficDir: TrafficDir;
  goalType: MissionGoalType;
  targetValue: number;
  timeLimitSec: number;
  recommendedTier: 1 | 2 | 3 | 4;
  baseReward: number;
  star2Bonus: number;
  star3Bonus: number;
}

export interface RaceConfig {
  mode: GameMode;
  biome: BiomeId;
  mood: TimeMood;
  weather: WeatherId;
  trafficDir: TrafficDir;
  missionId?: string;
  seed?: number;
}

export interface UserSettings {
  quality: QualityTier;
  resScale: number; // 0.5 .. 1.0
  adaptiveDpr: boolean;
  liveMirror: boolean;
  fpsCap: 0 | 30 | 60;
  cameraLeanPercent: number; // 0 .. 1
  cameraElevation: number; // 0 = level/low view, 1 = high slightly top-down view
  fov: number; // 60 .. 95
  fovWarpPercent: number; // 0 .. 1
  cameraMode: CameraMode;
  screenShakePercent: number; // 0 .. 1
  speedUnit: SpeedUnit;
  highContrast: boolean;
  colorblindCues: boolean;
  touchControls: 'auto' | 'on' | 'off';
  steerMode: 'touch' | 'buttons' | 'tilt';
  tiltSensitivity: number; // 0.3 .. 2.5
  masterVolume: number; // 0 .. 1
  engineVolume: number; // 0 .. 1
  sfxVolume: number; // 0 .. 1
  musicVolume: number; // 0 .. 1
  riderVoice: RiderVoice;
  voiceEnabled: boolean;
  voiceVolume: number; // 0 .. 1
  voiceLang: VoiceLanguage;
  muted: boolean;
  lang: Language;
  showFps: boolean;
}

export interface BikeProgress {
  powerLvl: number;    // 0 .. 5
  handlingLvl: number; // 0 .. 5
  brakingLvl: number;  // 0 .. 5
  paintId: string;
  gloveId: string;
}

export interface GhostSample {
  t: number;
  z: number;
  x: number;
}

export interface PlayerSave {
  version: 1;
  cash: number;
  selectedBikeId: string;
  ownedBikes: string[];
  ownedPaints: string[];
  ownedGloves: string[];
  bikeProgress: Record<string, BikeProgress>;
  missionStars: Record<string, 1 | 2 | 3>;
  bestEndlessScore: number;
  bestEndlessDistM: number;
  bestTimeTrialDistM: number;
  bestPursuitTimeSec: number;
  pbGhost: GhostSample[];
  totalOvertakes: number;
  totalDistanceKm: number;
  bestRiotScore: number;
  blasterLevel: number; // 0 .. 5 fire intensity upgrade
  riderLevel: number;
  riderXp: number;
  settings: UserSettings;
  lastRaceConfig: RaceConfig;
}

export type RunEndReason = 'completed' | 'crashed' | 'timeup' | 'quit' | 'rival_won' | 'wrecked' | 'pedestrian';

export type CrashCause = 'traffic' | 'pedestrian' | 'wrecked' | 'obstacle';

export interface RunTelemetry {
  reason: RunEndReason;
  config: RaceConfig;
  durationSec: number;
  distanceM: number;
  score: number;
  maxSpeedKmh: number;
  closeOvertakes: number;
  highSpeedOvertakes: number;
  maxCombo: number;
  wrongWaySec: number;
  wheelieSec: number;
  draftSnaps: number;
  scrapes: number;
  coinsCollected: number;
  dronesDestroyed: number;
  airTimeSec: number;
  nearMissPedestrians: number;
  crashCause?: CrashCause;
  starsEarned: 0 | 1 | 2 | 3;
  cashDistance: number;
  cashOvertakes: number;
  cashWheelie: number;
  cashWrongWay: number;
  cashAction: number;
  cashMission: number;
  cashTotal: number;
  speedSamples: number[]; // sampled every 0.5s (km/h)
  ghostSamples: GhostSample[];
  newBest: boolean;
}
