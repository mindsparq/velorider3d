import type { BikeDef, BikeProgress, StatTriple, SwatchDef } from '../core/types';

export const BIKES: BikeDef[] = [
  { id: 'zipper-125', tier: 1, name: 'Zipper 125', styleLabel: 'Scooter · Single', engineProfile: 'single', cockpitStyle: 'scooter', base: { power: 12, handling: 78, braking: 62 }, max: { power: 26, handling: 88, braking: 74 }, price: 0, defaultPaint: 'ember-orange', perk: 'Agile starter urban agility' },
  { id: 'metropulse-200', tier: 1, name: 'MetroPulse 200', styleLabel: 'Commuter · Single', engineProfile: 'single', cockpitStyle: 'naked', base: { power: 20, handling: 74, braking: 64 }, max: { power: 34, handling: 84, braking: 76 }, price: 2200, defaultPaint: 'track-cyan', perk: 'Crisp braking balance' },
  { id: 'trailwing-300', tier: 1, name: 'TrailWing 300', styleLabel: 'Dual-Sport · Single', engineProfile: 'single', cockpitStyle: 'adventure', base: { power: 28, handling: 72, braking: 68 }, max: { power: 44, handling: 82, braking: 80 }, price: 4800, defaultPaint: 'alpine-white', perk: '+5% rain/snow grip stability' },

  { id: 'volttwin-400', tier: 2, name: 'VoltTwin 400', styleLabel: 'Street Naked · P-Twin', engineProfile: 'ptwin', cockpitStyle: 'naked', base: { power: 38, handling: 76, braking: 72 }, max: { power: 54, handling: 86, braking: 84 }, price: 8500, defaultPaint: 'cobalt-blue', perk: 'Punchy mid-range overtake surge' },
  { id: 'ironhorse-650', tier: 2, name: 'IronHorse 650', styleLabel: 'Cruiser · V-Twin', engineProfile: 'vtwin', cockpitStyle: 'cruiser', base: { power: 44, handling: 60, braking: 66 }, max: { power: 60, handling: 72, braking: 78 }, price: 12000, defaultPaint: 'matte-graphite', perk: 'Heavy scrape resistance' },
  { id: 'apexr-600', tier: 2, name: 'ApexR 600', styleLabel: 'Supersport · Inline-4', engineProfile: 'inline4', cockpitStyle: 'sport', base: { power: 54, handling: 78, braking: 76 }, max: { power: 68, handling: 88, braking: 88 }, price: 17500, defaultPaint: 'signal-red', perk: 'Tight aero slipstream cone' },

  { id: 'nomad-900', tier: 3, name: 'Nomad 900 ADV', styleLabel: 'Adventure · P-Twin', engineProfile: 'ptwin', cockpitStyle: 'adventure', base: { power: 62, handling: 70, braking: 80 }, max: { power: 76, handling: 82, braking: 90 }, price: 25000, defaultPaint: 'desert-sand', perk: 'Best bad-weather stopping power' },
  { id: 'vortex-750r', tier: 3, name: 'Vortex 750R', styleLabel: 'Track Naked · Inline-4', engineProfile: 'inline4', cockpitStyle: 'naked', base: { power: 68, handling: 84, braking: 82 }, max: { power: 82, handling: 92, braking: 92 }, price: 34000, defaultPaint: 'lime-volt', perk: 'Razor-sharp lane weave' },
  { id: 'phantom-1000', tier: 3, name: 'Phantom 1000', styleLabel: 'Superbike · Inline-4', engineProfile: 'inline4', cockpitStyle: 'sport', base: { power: 76, handling: 82, braking: 84 }, max: { power: 88, handling: 92, braking: 94 }, price: 46000, defaultPaint: 'midnight-violet', perk: 'High-speed >150 bonus boost' },

  { id: 'thunderbolt-1200', tier: 4, name: 'ThunderBolt 1200', styleLabel: 'Muscle Cruiser · V-Twin', engineProfile: 'vtwin', cockpitStyle: 'cruiser', base: { power: 82, handling: 68, braking: 80 }, max: { power: 94, handling: 80, braking: 90 }, price: 60000, defaultPaint: 'slate-silver', perk: 'Brutal straight-line torque' },
  { id: 'stratos-h2', tier: 4, name: 'Stratos H2', styleLabel: 'Hyper-Tourer · Inline-4', engineProfile: 'inline4', cockpitStyle: 'sport', base: { power: 88, handling: 82, braking: 88 }, max: { power: 97, handling: 92, braking: 96 }, price: 78000, defaultPaint: 'track-cyan', perk: 'Fastest gear-shift recovery' },
  { id: 'veloce-x1', tier: 4, name: 'Veloce X-1', styleLabel: 'Prototype · Inline-4', engineProfile: 'inline4', cockpitStyle: 'sport', base: { power: 92, handling: 88, braking: 92 }, max: { power: 100, handling: 100, braking: 100 }, price: 98000, defaultPaint: 'ember-orange', perk: 'Peak 335 km/h hyperbike' }
];

export const PAINTS: SwatchDef[] = [
  { id: 'ember-orange', name: 'Ember Amber', hex: '#f59e0b', price: 0 },
  { id: 'slate-silver', name: 'Slate Silver', hex: '#94a3b8', price: 0 },
  { id: 'signal-red', name: 'Signal Crimson', hex: '#e11d48', price: 450 },
  { id: 'cobalt-blue', name: 'Cobalt Alloy', hex: '#2563eb', price: 450 },
  { id: 'track-cyan', name: 'Track Cyan', hex: '#06b6d4', price: 650 },
  { id: 'alpine-white', name: 'Alpine Pearl', hex: '#e2e8f0', price: 650 },
  { id: 'matte-graphite', name: 'Stealth Carbon', hex: '#334155', price: 900 },
  { id: 'desert-sand', name: 'Canyon Gold', hex: '#ca8a04', price: 900 },
  { id: 'lime-volt', name: 'Apex Lime', hex: '#84cc16', price: 1100 },
  { id: 'midnight-violet', name: 'Night Plum', hex: '#7c3aed', price: 1200 }
];

export const GLOVES: SwatchDef[] = [
  { id: 'carbon-black', name: 'Carbon Grip', hex: '#1f2937', accent: '#64748b', price: 0 },
  { id: 'amber-pro', name: 'Telemetry Amber', hex: '#b45309', accent: '#fbbf24', price: 350 },
  { id: 'crimson-race', name: 'Track Crimson', hex: '#9f1239', accent: '#fb7185', price: 450 },
  { id: 'arctic-slate', name: 'Arctic Touring', hex: '#475569', accent: '#e2e8f0', price: 450 },
  { id: 'cyan-mesh', name: 'Aero Cyan', hex: '#155e75', accent: '#22d3ee', price: 600 },
  { id: 'forest-leather', name: 'Heritage Tan', hex: '#78350f', accent: '#d97706', price: 750 }
];

export function getBikeById(id: string): BikeDef {
  return BIKES.find(b => b.id === id) ?? BIKES[0];
}

export function getEffectiveStats(bike: BikeDef, progress?: BikeProgress): StatTriple {
  const pLvl = Math.max(0, Math.min(5, progress?.powerLvl ?? 0));
  const hLvl = Math.max(0, Math.min(5, progress?.handlingLvl ?? 0));
  const bLvl = Math.max(0, Math.min(5, progress?.brakingLvl ?? 0));
  return {
    power: Math.round(bike.base.power + ((bike.max.power - bike.base.power) * pLvl) / 5),
    handling: Math.round(bike.base.handling + ((bike.max.handling - bike.base.handling) * hLvl) / 5),
    braking: Math.round(bike.base.braking + ((bike.max.braking - bike.base.braking) * bLvl) / 5)
  };
}

export function getUpgradeCost(bike: BikeDef, currentLvl: number): number {
  const baseScale = Math.max(1800, bike.price);
  return Math.round((baseScale * (0.09 + currentLvl * 0.032)) / 50) * 50;
}

export function getTopSpeedKmh(stats: StatTriple): number {
  return Math.round(130 + 2.05 * stats.power);
}

export function estimateZeroToHundredSec(stats: StatTriple): number {
  const accel = 4.2 + 0.088 * stats.power;
  const est = 27.78 / (accel * 0.86);
  return Number(Math.max(2.1, Math.min(9.5, est)).toFixed(1));
}
