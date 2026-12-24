import type { BiomeId } from '../core/types';

export const LANE_WIDTH = 3.6;
export const LANE_COUNT = 4;
export const ROAD_WIDTH = LANE_WIDTH * LANE_COUNT; // 14.4 m
export const ROAD_HALF_WIDTH = ROAD_WIDTH / 2;     // 7.2 m
export const LANE_CENTERS: readonly number[] = [-5.4, -1.8, 1.8, 5.4];

export interface RoadSample {
  x: number;
  y: number;
  dx: number; // dX / dS (tangent slope)
  dy: number; // dY / dS (grade slope)
}

interface CurveProfile {
  a1: number;
  w1: number;
  a2: number;
  w2: number;
  h1: number;
  v1: number;
}

const BIOME_CURVES: Record<BiomeId, CurveProfile> = {
  highway: { a1: 9.5, w1: 0.0046, a2: 3.5, w2: 0.0115, h1: 2.2, v1: 0.0062 },
  desert:  { a1: 12.5, w1: 0.0038, a2: 4.0, w2: 0.0092, h1: 3.2, v1: 0.0054 },
  city:    { a1: 6.5, w1: 0.0055, a2: 2.4, w2: 0.013, h1: 1.4, v1: 0.007 },
  winter:  { a1: 11.0, w1: 0.0052, a2: 4.8, w2: 0.0108, h1: 3.5, v1: 0.0068 }
};

/**
 * Pure parametric highway curve & gentle elevation function.
 * `s` is forward distance traveled along the highway in meters (positive forward).
 * Keeps lateral deflection <= ~14 m over 400 m and grade < 3.5° for >= 120 m sightlines.
 */
export function sampleRoadCenter(s: number, biome: BiomeId, out: RoadSample): RoadSample {
  const p = BIOME_CURVES[biome];
  const x = p.a1 * Math.sin(p.w1 * s) + p.a2 * Math.sin(p.w2 * s);
  const dx = p.a1 * p.w1 * Math.cos(p.w1 * s) + p.a2 * p.w2 * Math.cos(p.w2 * s);
  const y = p.h1 * Math.sin(p.v1 * s);
  const dy = p.h1 * p.v1 * Math.cos(p.v1 * s);
  out.x = x;
  out.y = y;
  out.dx = dx;
  out.dy = dy;
  return out;
}

/**
 * Returns road world-offset relative to camera longitudinal coordinate `sCam`,
 * making curves visually sweep away from the straight rider horizon smoothly.
 */
export function sampleRelativeRoadOffset(sWorld: number, sCam: number, biome: BiomeId, out: RoadSample): RoadSample {
  const c = BIOME_CURVES[biome];
  const x0 = c.a1 * Math.sin(c.w1 * sCam) + c.a2 * Math.sin(c.w2 * sCam);
  const dx0 = c.a1 * c.w1 * Math.cos(c.w1 * sCam) + c.a2 * c.w2 * Math.cos(c.w2 * sCam);
  const y0 = c.h1 * Math.sin(c.v1 * sCam);
  const dy0 = c.h1 * c.v1 * Math.cos(c.v1 * sCam);

  const ds = sWorld - sCam;
  const x = c.a1 * Math.sin(c.w1 * sWorld) + c.a2 * Math.sin(c.w2 * sWorld);
  const y = c.h1 * Math.sin(c.v1 * sWorld);
  const dx = c.a1 * c.w1 * Math.cos(c.w1 * sWorld) + c.a2 * c.w2 * Math.cos(c.w2 * sWorld);
  const dy = c.h1 * c.v1 * Math.cos(c.v1 * sWorld);

  out.x = (x - x0) - dx0 * ds;
  out.y = (y - y0) - dy0 * ds;
  out.dx = dx - dx0;
  out.dy = dy - dy0;
  return out;
}
