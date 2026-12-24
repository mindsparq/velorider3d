import type { BiomeId, MissionDef, MissionGoalType, TimeMood, TrafficDir, WeatherId } from '../core/types';

const CHAPTER_CONFIG: Record<1 | 2 | 3 | 4, { biome: BiomeId; moods: TimeMood[]; weathers: WeatherId[]; baseReward: number }> = {
  1: { biome: 'highway', moods: ['morning', 'sunset', 'morning', 'night'], weathers: ['dry', 'dry', 'dry', 'rain'], baseReward: 650 },
  2: { biome: 'desert', moods: ['morning', 'sunset', 'night'], weathers: ['dry', 'dry', 'rain'], baseReward: 1800 },
  3: { biome: 'city', moods: ['sunset', 'night', 'night'], weathers: ['dry', 'rain', 'rain'], baseReward: 4200 },
  4: { biome: 'winter', moods: ['morning', 'sunset', 'night'], weathers: ['snow', 'dry', 'snow'], baseReward: 9000 }
};

const TITLES: Record<MissionGoalType, string[]> = {
  overtake: ['Traffic Thread', 'Gap Rush', 'Mirror Dash', 'Weave Sprint', 'Slipstream Run'],
  distance: ['Express Run', 'Horizon Push', 'Long Haul', 'Coastline Blitz', 'Endurance Stretch'],
  score: ['Combo Hunter', 'Point Blitz', 'Score Surge', 'Master Flow', 'Apex Score'],
  speed_sustain: ['Redline Hold', 'Flat-Out Cruise', 'Hyper Pace', 'Turbine Run', 'Velocity Gate'],
  wrong_way: ['Opposite Dare', 'Contra Lane', 'Head-On Grit', 'Double Risk', 'Reverse Rush'],
  wheelie: ['One-Wheel Show', 'Sky Fork', 'Balance Act', 'Rear Tire King', 'Apex Lift'],
  pursuit: ['Rival Duel', 'Shadow Chase', 'Apex Rival', 'Midnight Duel', 'Final Crown'],
  coins: ['Coin Rush', 'Loose Change', 'Golden Lane', 'Mint Condition', 'Vault Runner'],
  drones: ['Drone Sweep', 'Riot Control', 'Sky Breaker', 'Circuit Purge', 'Iron Talon'],
  stunts: ['Air Time', 'Ramp Riot', 'Hang Time', 'High Arc', 'Gravity Check']
};

const RIOT_OPS_GOALS: MissionGoalType[] = [
  'coins', 'drones', 'stunts', 'overtake', 'drones', 'score',
  'coins', 'pursuit', 'stunts', 'speed_sustain', 'wrong_way', 'wheelie'
];
const RIOT_OPS_BIOMES: BiomeId[] = ['city', 'highway', 'desert', 'winter'];
const RIOT_OPS_MOODS: TimeMood[] = ['night', 'sunset', 'morning'];
const RIOT_OPS_WEATHERS: WeatherId[] = ['rain', 'dry', 'snow'];

export const MISSIONS: MissionDef[] = (() => {
  const list: MissionDef[] = [];
  const pattern: MissionGoalType[] = [
    'overtake', 'distance', 'wheelie', 'overtake', 'score',
    'speed_sustain', 'wrong_way', 'overtake', 'distance', 'pursuit'
  ];

  for (let ch = 1 as 1 | 2 | 3 | 4; ch <= 4; ch = (ch + 1) as 1 | 2 | 3 | 4) {
    const cfg = CHAPTER_CONFIG[ch];
    for (let i = 0; i < 10; i++) {
      const idx = (ch - 1) * 10 + i + 1;
      const goalType = pattern[i];
      const mood = cfg.moods[i % cfg.moods.length];
      const weather = i === 9 && ch === 4 ? 'snow' : cfg.weathers[i % cfg.weathers.length];
      const trafficDir: TrafficDir = goalType === 'wrong_way' || i % 2 === 1 ? 'twoway' : 'oneway';

      let targetValue = 10;
      let timeLimitSec = 65;

      switch (goalType) {
        case 'overtake':
          targetValue = 6 + ch * 4 + Math.floor(i * 1.1);
          timeLimitSec = 60 + ch * 6;
          break;
        case 'distance':
          targetValue = 1200 + ch * 750 + i * 240;
          timeLimitSec = 52 + ch * 7;
          break;
        case 'score':
          targetValue = Math.round((2000 + ch * 3500 + i * 950) / 100) * 100;
          timeLimitSec = 65 + ch * 5;
          break;
        case 'speed_sustain':
          targetValue = 5 + ch * 2 + Math.floor(i * 0.6); // seconds above threshold
          timeLimitSec = 58 + ch * 4;
          break;
        case 'wrong_way':
          targetValue = 4 + ch * 2 + Math.floor(i * 0.5); // seconds in oncoming lane
          timeLimitSec = 62;
          break;
        case 'wheelie':
          targetValue = 3 + ch + Math.floor(i * 0.4); // seconds wheeling
          timeLimitSec = 60;
          break;
        case 'pursuit':
          targetValue = 1800 + ch * 900; // meters sprint race vs rival ghost
          timeLimitSec = 55 + ch * 6;
          break;
      }

      const baseReward = Math.round((cfg.baseReward * (1 + i * 0.12)) / 50) * 50;
      list.push({
        id: `m-${String(idx).padStart(2, '0')}`,
        index: idx,
        chapter: ch,
        title: TITLES[goalType][(ch + i) % TITLES[goalType].length],
        biome: cfg.biome,
        mood,
        weather,
        trafficDir,
        goalType,
        targetValue,
        timeLimitSec,
        recommendedTier: ch,
        baseReward,
        star2Bonus: Math.round(baseReward * 0.2),
        star3Bonus: Math.round(baseReward * 0.4)
      });
    }
  }

  // Chapter 5 — Road Riot Evolution: 12 action missions (coins, drones, stunts + remix)
  const riotBiomeCycle: BiomeId[] = ['city', 'highway', 'desert', 'winter'];
  for (let i = 0; i < 12; i++) {
    const idx = 41 + i;
    const goalType = RIOT_OPS_GOALS[i];
    const biome = goalType === 'pursuit' ? 'winter' : (i === 11 ? 'city' : riotBiomeCycle[i % 4]);
    const mood = RIOT_OPS_MOODS[(i + 1) % RIOT_OPS_MOODS.length];
    const weather: WeatherId = biome === 'winter' ? 'snow' : biome === 'city' ? (i % 2 === 0 ? 'rain' : 'dry') : RIOT_OPS_WEATHERS[i % 3];
    const trafficDir: TrafficDir = goalType === 'wrong_way' || i % 2 === 1 ? 'twoway' : 'oneway';

    let targetValue = 10;
    let timeLimitSec = 70;
    switch (goalType) {
      case 'coins':
        targetValue = 18 + i * 2;
        timeLimitSec = 64 + i * 2;
        break;
      case 'drones':
        targetValue = 4 + Math.floor(i / 2);
        timeLimitSec = 66 + i * 2;
        break;
      case 'stunts':
        targetValue = 3 + Math.floor(i / 4); // cumulative air-time seconds
        timeLimitSec = 72 + i;
        break;
      case 'overtake':
        targetValue = 14 + i;
        timeLimitSec = 72;
        break;
      case 'score':
        targetValue = Math.round((18000 + i * 900) / 100) * 100;
        timeLimitSec = 78;
        break;
      case 'pursuit':
        targetValue = 6200;
        timeLimitSec = 86;
        break;
      case 'speed_sustain':
        targetValue = 16;
        timeLimitSec = 76;
        break;
      case 'wrong_way':
        targetValue = 13;
        timeLimitSec = 70;
        break;
      case 'wheelie':
        targetValue = 8;
        timeLimitSec = 70;
        break;
    }
    const baseReward = Math.round((12500 * (1 + i * 0.11)) / 50) * 50;
    list.push({
      id: `m-${String(idx).padStart(2, '0')}`,
      index: idx,
      chapter: 5,
      title: TITLES[goalType][i % TITLES[goalType].length],
      biome,
      mood,
      weather,
      trafficDir,
      goalType,
      targetValue,
      timeLimitSec,
      recommendedTier: 4,
      baseReward,
      star2Bonus: Math.round(baseReward * 0.2),
      star3Bonus: Math.round(baseReward * 0.4)
    });
  }
  return list;
})();

export function getMissionById(id?: string): MissionDef | undefined {
  if (!id) return undefined;
  return MISSIONS.find(m => m.id === id);
}

export function formatMissionGoal(m: MissionDef): string {
  switch (m.goalType) {
    case 'overtake': return `Pass ${m.targetValue} closely (>100 km/h)`;
    case 'distance': return `Ride ${(m.targetValue / 1000).toFixed(1)} km`;
    case 'score': return `Score ${m.targetValue.toLocaleString()} pts`;
    case 'speed_sustain': return `Hold >${120 + m.recommendedTier * 25} km/h for ${m.targetValue}s`;
    case 'wrong_way': return `Wrong-Way for ${m.targetValue}s`;
    case 'wheelie': return `Wheelie for ${m.targetValue}s`;
    case 'pursuit': return `Beat Rival (${(m.targetValue / 1000).toFixed(1)} km)`;
    case 'coins': return `Collect ${m.targetValue} coins`;
    case 'drones': return `Destroy ${m.targetValue} Riot Drones with the blaster [F]`;
    case 'stunts': return `Land ${m.targetValue}s total ramp air-time`;
  }
}
