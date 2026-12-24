import type { BiomeId, TimeMood } from '../core/types';

export interface BiomeVisualConfig {
  groundColor: string;
  roadColor: string;
  shoulderColor: string;
  barrierColor: string;
  propPrimary: string;
  propSecondary: string;
  mountainColor: string;
}

export const BIOME_VISUALS: Record<BiomeId, BiomeVisualConfig> = {
  highway: {
    groundColor: '#2f4229',
    roadColor: '#23262c',
    shoulderColor: '#3a3f47',
    barrierColor: '#9aa3af',
    propPrimary: '#1f4d2e',
    propSecondary: '#4b5563',
    mountainColor: '#3c5068'
  },
  desert: {
    groundColor: '#b57b4a',
    roadColor: '#2d2b2a',
    shoulderColor: '#8d6442',
    barrierColor: '#c29b76',
    propPrimary: '#4d7c43',
    propSecondary: '#9c4e32',
    mountainColor: '#8a4d31'
  },
  city: {
    groundColor: '#1f242e',
    roadColor: '#1b1f26',
    shoulderColor: '#2c3340',
    barrierColor: '#64748b',
    propPrimary: '#334155',
    propSecondary: '#475569',
    mountainColor: '#222c40'
  },
  winter: {
    groundColor: '#d9e5f0',
    roadColor: '#28303b',
    shoulderColor: '#9eb1c4',
    barrierColor: '#cbd5e1',
    propPrimary: '#244743',
    propSecondary: '#e2edf7',
    mountainColor: '#94adc4'
  }
};

export interface MoodVisualConfig {
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  isNight: boolean;
}

export const MOOD_VISUALS: Record<TimeMood, MoodVisualConfig> = {
  morning: {
    skyTop: '#2c6fc9',
    skyHorizon: '#d6e9fb',
    fogColor: '#bfd9f2',
    sunColor: '#fff4dd',
    sunIntensity: 1.75,
    sunPos: [45, 58, -80],
    hemiSky: '#a8d1ff',
    hemiGround: '#3d4536',
    hemiIntensity: 0.9,
    isNight: false
  },
  sunset: {
    skyTop: '#252f66',
    skyHorizon: '#f59c5b',
    fogColor: '#c97e57',
    sunColor: '#ffaa63',
    sunIntensity: 1.55,
    sunPos: [-55, 22, -110],
    hemiSky: '#ffa87a',
    hemiGround: '#352630',
    hemiIntensity: 0.78,
    isNight: false
  },
  night: {
    skyTop: '#070b14',
    skyHorizon: '#1b2944',
    fogColor: '#111c30',
    sunColor: '#9ec0ff',
    sunIntensity: 0.82,
    sunPos: [30, 50, -90],
    hemiSky: '#4a6ba8',
    hemiGround: '#1a2233',
    hemiIntensity: 0.92,
    isNight: true
  }
};
