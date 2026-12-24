import type { QualityTier } from './types';

export interface QualityPreset {
  tier: QualityTier;
  resScale: number;
  maxTraffic: number;
  drawDistance: number;
  weatherParticles: number;
  liveMirror: boolean;
  mirrorWidth: number;
  mirrorHeight: number;
  shadows: boolean;
  propsPerSide: number;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  low: {
    tier: 'low',
    resScale: 0.75,
    maxTraffic: 26,
    drawDistance: 210,
    weatherParticles: 280,
    liveMirror: false,
    mirrorWidth: 0,
    mirrorHeight: 0,
    shadows: false,
    propsPerSide: 22
  },
  medium: {
    tier: 'medium',
    resScale: 1.0,
    maxTraffic: 34,
    drawDistance: 255,
    weatherParticles: 520,
    liveMirror: true,
    mirrorWidth: 256,
    mirrorHeight: 128,
    shadows: false,
    propsPerSide: 32
  },
  high: {
    tier: 'high',
    resScale: 1.0,
    maxTraffic: 42,
    drawDistance: 300,
    weatherParticles: 840,
    liveMirror: true,
    mirrorWidth: 384,
    mirrorHeight: 192,
    shadows: true,
    propsPerSide: 42
  }
};

export function detectInitialQualityTier(): QualityTier {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).toLowerCase() : '';
      // Only force low for soft rasterizers (swiftshader/llvmpipe), not for capable iGPU/dGPU
      if (/swiftshader|llvmpipe|software/.test(renderer)) {
        return 'low';
      }
      // Remove automatic iGPU/dGPU detection - let users choose quality preset freely
      // Previously: /intel|uhd|iris|hd graphics|vega|radeon\(tm\) graphics/.test(renderer) return 'low';
      if (/nvidia|rtx|gtx|rx\s?\d|apple m/.test(renderer)) {
        return 'high';
      }
    }
  } catch {
    // Fallback to safe low tier
  }
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return mem <= 8 ? 'low' : 'medium';
}

export class AdaptiveScaleController {
  private accFrames = 0;
  private accTime = 0;
  private stableHighTime = 0;
  private currentScale: number;
  private baseScale: number;
  public lastFps = 60;

  constructor(initialBaseScale: number) {
    this.baseScale = initialBaseScale;
    this.currentScale = initialBaseScale;
  }

  public setBaseScale(scale: number): void {
    this.baseScale = Math.max(0.5, Math.min(1.0, scale));
    this.currentScale = this.baseScale;
    this.stableHighTime = 0;
  }

  public getScale(): number {
    return this.currentScale;
  }

  /**
   * Call once per rendered frame with real wall-clock delta in seconds.
   * Returns true if pixel scale changed and renderer should resize.
   */
  public tick(dtSec: number, enabled: boolean): boolean {
    if (dtSec <= 0 || dtSec > 1) return false;
    this.accFrames++;
    this.accTime += dtSec;
    if (this.accTime < 1.0) return false;

    this.lastFps = Math.round(this.accFrames / this.accTime);
    this.accFrames = 0;
    this.accTime = 0;

    if (!enabled) return false;

    if (this.lastFps < 48 && this.currentScale > 0.55) {
      this.currentScale = Math.max(0.55, Number((this.currentScale - 0.1).toFixed(2)));
      this.stableHighTime = 0;
      return true;
    }

    if (this.lastFps >= 58 && this.currentScale < this.baseScale) {
      this.stableHighTime += 1;
      if (this.stableHighTime >= 4) {
        this.currentScale = Math.min(this.baseScale, Number((this.currentScale + 0.05).toFixed(2)));
        this.stableHighTime = 0;
        return true;
      }
    } else {
      this.stableHighTime = 0;
    }
    return false;
  }
}
