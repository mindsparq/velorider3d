import * as THREE from 'three';
import type { BiomeId, TimeMood } from '../core/types';
import { BIOME_VISUALS, MOOD_VISUALS } from './palette';

/**
 * Procedural PBR-style texture kit.
 * All maps are generated locally on <canvas> — zero external image downloads,
 * tiny bundle size, and deterministic visuals suitable for an iGPU budget.
 */

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Asphalt with tar seams, aggregate speckle and wet-sheen variation. */
export function createAsphaltTexture(twoWay: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = rng(twoWay ? 9917 : 4421);
  ctx.fillStyle = '#2a2d33';
  ctx.fillRect(0, 0, 512, 512);

  // Coarse aggregate patches
  for (let i = 0; i < 46; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 14 + rand() * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = 32 + Math.floor(rand() * 20);
    g.addColorStop(0, `rgba(${v},${v + 2},${v + 5},0.28)`);
    g.addColorStop(1, 'rgba(42,45,51,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine aggregate speckle (light and dark stones)
  for (let i = 0; i < 9000; i++) {
    const x = Math.floor(rand() * 512);
    const y = Math.floor(rand() * 512);
    const v = 24 + Math.floor(rand() * 52);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},${0.25 + rand() * 0.45})`;
    ctx.fillRect(x, y, 1 + (rand() > 0.86 ? 1 : 0), 1 + (rand() > 0.9 ? 1 : 0));
  }
  // Longitudinal tar seams & repaired cracks
  ctx.strokeStyle = 'rgba(14,16,20,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    let x = rand() * 512;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 24) {
      x += (rand() - 0.5) * 10;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Shoulder band
  ctx.fillStyle = '#3d434e';
  ctx.fillRect(0, 0, 20, 512);
  ctx.fillRect(492, 0, 20, 512);
  // Edge lines
  ctx.fillStyle = 'rgba(232,236,242,0.92)';
  ctx.fillRect(23, 0, 5, 512);
  ctx.fillRect(484, 0, 5, 512);

  // Lanes
  const lanePx = (484 - 28) / 4;
  for (let l = 1; l <= 3; l++) {
    const lx = 28 + l * lanePx;
    if (twoWay && l === 2) {
      // Double solid yellow center divider with slight wear
      ctx.fillStyle = 'rgba(245,158,11,0.92)';
      ctx.fillRect(lx - 7, 0, 5, 512);
      ctx.fillRect(lx + 2, 0, 5, 512);
    } else {
      // Dashed white lane divider (3m stripe / 6m gap scale baked into 512 tile)
      ctx.fillStyle = 'rgba(226,232,240,0.88)';
      for (let y = 0; y < 512; y += 128) {
        ctx.fillRect(lx - 3, y + 12, 6, 62);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Matching bump map for the road (cadence from aggregate + subtle seams). */
export function createAsphaltBumpTexture(): THREE.Texture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = rng(77123);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) {
    const v = 80 + Math.floor(rand() * 95);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.floor(rand() * 256), Math.floor(rand() * 256), 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Terrain ground map per biome. Tiled over the large ground plane. */
export function createGroundTexture(biome: BiomeId): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rand = rng(1000 + biome.length * 97 + biome.charCodeAt(0));
  const base: Record<BiomeId, string> = {
    highway: '#33452e',
    desert: '#b07a48',
    city: '#232a35',
    winter: '#dbe6f0'
  };
  ctx.fillStyle = base[biome];
  ctx.fillRect(0, 0, 512, 512);

  // Broad mottling
  for (let i = 0; i < 90; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 20 + rand() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (biome === 'highway') {
      g.addColorStop(0, rand() > 0.5 ? 'rgba(74,98,52,0.32)' : 'rgba(42,56,37,0.32)');
    } else if (biome === 'desert') {
      g.addColorStop(0, rand() > 0.5 ? 'rgba(210,158,98,0.38)' : 'rgba(140,92,52,0.32)');
    } else if (biome === 'city') {
      g.addColorStop(0, rand() > 0.5 ? 'rgba(58,68,84,0.35)' : 'rgba(24,30,40,0.35)');
    } else {
      g.addColorStop(0, rand() > 0.5 ? 'rgba(246,250,255,0.5)' : 'rgba(190,208,226,0.38)');
    }
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Detail strokes
  if (biome === 'highway' || biome === 'winter') {
    for (let i = 0; i < 2600; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const len = 3 + rand() * 7;
      ctx.strokeStyle = biome === 'winter'
        ? `rgba(255,255,255,${0.15 + rand() * 0.35})`
        : `rgba(${70 + rand() * 40},${96 + rand() * 45},${48 + rand() * 25},${0.35 + rand() * 0.4})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 3, y - len);
      ctx.stroke();
    }
  } else if (biome === 'desert') {
    for (let i = 0; i < 1600; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = `rgba(${90 + rand() * 60},${60 + rand() * 40},${35 + rand() * 25},${0.25 + rand() * 0.35})`;
      ctx.fillRect(x, y, 2 + rand() * 3, 1 + rand() * 2);
    }
  } else {
    // City: paving joints
    ctx.strokeStyle = 'rgba(12,16,22,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 512; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.repeat.set(36, 36);
  return tex;
}

/** Building facade: albedo + window emissive map. */
export function createFacadeTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const W = 256, H = 512;
  const [c, ctx] = makeCanvas(W, H);
  const [ec, ectx] = makeCanvas(W, H);
  const rand = rng(5150);

  // Concrete / curtain-wall base
  ctx.fillStyle = '#c9d2de';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 1600; i++) {
    const v = 150 + Math.floor(rand() * 70);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 8},0.18)`;
    ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 5, 2 + rand() * 5);
  }
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  // Floor bands
  const floors = 12;
  const cols = 5;
  const fh = H / floors;
  const cw = W / cols;
  for (let f = 0; f < floors; f++) {
    // Spandrel band
    ctx.fillStyle = f % 2 === 0 ? 'rgba(92,104,122,0.85)' : 'rgba(120,132,148,0.8)';
    ctx.fillRect(0, f * fh, W, 5);
    for (let col = 0; col < cols; col++) {
      const x = col * cw + 6;
      const y = f * fh + 10;
      const w = cw - 12;
      const h = fh - 17;
      // Glass reflection gradient
      const gg = ctx.createLinearGradient(x, y, x + w, y + h);
      gg.addColorStop(0, '#2f435e');
      gg.addColorStop(0.45, '#4f6f92');
      gg.addColorStop(0.5, '#7b9cc0');
      gg.addColorStop(1, '#223247');
      ctx.fillStyle = gg;
      ctx.fillRect(x, y, w, h);
      // Mullion
      ctx.fillStyle = 'rgba(20,28,40,0.85)';
      ctx.fillRect(x + w * 0.5 - 1, y, 2, h);
      ctx.fillRect(x, y + h * 0.55, w, 1.5);
      // Some lit office windows for night emissive map
      if (rand() < 0.32) {
        const warm = rand() < 0.72;
        const col2 = warm ? '#ffd48a' : '#bfe3ff';
        ectx.fillStyle = col2;
        ectx.globalAlpha = 0.55 + rand() * 0.45;
        ectx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ectx.globalAlpha = 1;
        // silhouette blinds
        ectx.fillStyle = 'rgba(20,20,20,0.4)';
        ectx.fillRect(x + 2, y + h * 0.72, w - 4, h * 0.28);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/** Sky dome equirectangular-feel texture with clouds, sun glow and stars. */
export function createSkyTexture(mood: TimeMood, biome: BiomeId): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const mv = MOOD_VISUALS[mood];
  const bv = BIOME_VISUALS[biome];
  const skyTop = new THREE.Color(mv.skyTop);
  const skyHor = new THREE.Color(mv.skyHorizon);
  const ground = new THREE.Color(bv.groundColor);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, `#${skyTop.getHexString()}`);
  grad.addColorStop(0.34, `#${skyTop.lerp(skyHor, 0.55).getHexString()}`);
  grad.addColorStop(0.52, `#${skyHor.getHexString()}`);
  grad.addColorStop(0.56, `#${skyHor.clone().lerp(ground, 0.45).getHexString()}`);
  grad.addColorStop(1.0, `#${ground.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Stars at night
  if (mv.isNight) {
    const rand = rng(31337);
    for (let i = 0; i < 240; i++) {
      const x = rand() * 512;
      const y = rand() * 118;
      ctx.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.7})`;
      ctx.fillRect(x, y, rand() > 0.85 ? 2 : 1, rand() > 0.85 ? 2 : 1);
    }
  }

  // Layered clouds
  const rand = rng(808 + biome.length);
  if (biome !== 'desert' || mood !== 'morning') {
    for (let i = 0; i < 22; i++) {
      const cx = rand() * 512;
      const cy = 52 + rand() * 76;
      const rx = 26 + rand() * 66;
      const ry = 6 + rand() * 12;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      const cloudCol = mv.isNight
        ? 'rgba(28,40,64,0.55)'
        : mood === 'sunset'
          ? `rgba(255,${150 + Math.floor(rand() * 50)},${110 + Math.floor(rand() * 40)},0.35)`
          : 'rgba(255,255,255,0.4)';
      g.addColorStop(0, cloudCol);
      g.addColorStop(0.65, cloudCol.replace(/[\d.]+\)$/, '0.15)'));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.translate(-cx, -cy);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Sun / moon glow
  const sunX = mood === 'sunset' ? 96 : mood === 'morning' ? 372 : 410;
  const sunY = mood === 'sunset' ? 132 : mood === 'morning' ? 60 : 54;
  const sunCol = mood === 'night' ? 'rgba(190,215,255,' : mood === 'sunset' ? 'rgba(255,176,96,' : 'rgba(255,246,214,';
  const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 88);
  sg.addColorStop(0, `${sunCol}0.95)`);
  sg.addColorStop(0.14, `${sunCol}0.85)`);
  sg.addColorStop(0.35, `${sunCol}0.24)`);
  sg.addColorStop(1, `${sunCol}0)`);
  ctx.fillStyle = sg;
  ctx.fillRect(sunX - 96, sunY - 96, 192, 192);
  ctx.fillStyle = `${sunCol}1)`;
  ctx.beginPath();
  ctx.arc(sunX, sunY, mood === 'night' ? 8 : 11, 0, Math.PI * 2);
  ctx.fill();

  // Horizon haze band
  const hz = ctx.createLinearGradient(0, 112, 0, 168);
  hz.addColorStop(0, 'rgba(255,255,255,0)');
  hz.addColorStop(0.5, mood === 'night' ? 'rgba(80,110,160,0.15)' : 'rgba(255,235,205,0.22)');
  hz.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hz;
  ctx.fillRect(0, 112, 512, 56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generate a PMREM environment map from the same sky palette so metallic paint,
 * visors, glass and wet asphalt pick up believable sky reflections.
 */
export function createEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  mood: TimeMood,
  biome: BiomeId
): THREE.Texture {
  const mv = MOOD_VISUALS[mood];
  const bv = BIOME_VISUALS[biome];
  const [c, ctx] = makeCanvas(256, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, mv.skyTop);
  grad.addColorStop(0.48, mv.skyHorizon);
  grad.addColorStop(0.52, mv.fogColor);
  grad.addColorStop(0.62, bv.groundColor);
  grad.addColorStop(1, '#11151b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  // Sun hotspot
  const sx = mood === 'sunset' ? 48 : mood === 'morning' ? 186 : 205;
  const sy = mood === 'sunset' ? 62 : 34;
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 42);
  g.addColorStop(0, mood === 'night' ? 'rgba(180,210,255,0.9)' : 'rgba(255,245,225,0.95)');
  g.addColorStop(0.35, mood === 'night' ? 'rgba(120,160,230,0.35)' : 'rgba(255,210,150,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  // Ground bounce band
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(0, 82, 256, 46);

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return rt.texture;
}

/** Small radial glow sprite texture for streetlamps / headlights. */
export function createGlowTexture(color = '#ffdf9e'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color);
  g.addColorStop(0.28, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
