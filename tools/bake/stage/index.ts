import type { Material } from '../../../src/shared/palette.ts';
import type { PackClip } from '../lib/atlas.ts';
import { SHADE, packIndex } from '../lib/raster.ts';
import { FxCanvas, fx, hash, noise } from '../fx/canvas.ts';

const { DEEP, DARK, MID, LIGHT, SPEC, GLOW } = SHADE;
const M = { ink: 1, paper: 2, lantern: 3, floor: 4, lamp: 5 } as const;

/** Background hills and paper screens behind the fighters. Drawn once, scrolled at parallax speed. */
function backdrop(c: FxCanvas, layer: number): void {
  c.each((x, y) => {
    if (layer === 0) {
      // Far paper sky with a sun disc and drifting clouds.
      const sun = Math.hypot(x - 90, y - 150) < 26;
      if (sun) return packIndex(M.lantern, y > 140 ? LIGHT : SPEC);
      const band = y / 300;
      return packIndex(M.paper, band > 0.5 ? DARK : MID);
    }
    // Mid and near hills: silhouettes with a rim line.
    const base = layer === 1 ? 60 : 24;
    const crest = base + 36 * noise(x * 0.012 + layer * 7, 3, layer) + 14 * noise(x * 0.05, 9, layer + 4);
    if (y > crest) return 0;
    if (y > crest - 1.4) return packIndex(M.ink, GLOW);
    return packIndex(M.ink, layer === 1 ? DARK : DEEP);
  });
}

/** Stage floor: a wet paper plank band with a lit rim. */
function floor(c: FxCanvas): void {
  c.each((x, y) => {
    if (y > 14) return 0;
    if (y > 13) return packIndex(M.lamp, GLOW);
    const plank = Math.floor((x + 40) / 36) % 2;
    const grain = hash(Math.floor(x / 3), Math.floor(y / 2), 77);
    return packIndex(M.floor, grain > 0.8 ? LIGHT : plank ? MID : DARK);
  });
}

export function bakeStage(): { clips: PackClip[]; materials: (Material | null)[] } {
  const materials: (Material | null)[] = [];
  materials[M.ink] = { ramp: ['#070914', '#0c1020', '#151b32', '#28345a', '#4a5e8c'], line: '#8ef4ee', glow: 0.3 };
  materials[M.paper] = { ramp: ['#7a6e8e', '#9d92b0', '#c2bad0', '#e4dfeb', '#f7f4fb'], line: '#3c3450' };
  materials[M.lantern] = { ramp: ['#8a3416', '#e0622a', '#ff9a4a', '#ffd48a', '#fff6e0'], line: '#4a1a0c', glow: 0.9 };
  materials[M.floor] = { ramp: ['#2a2238', '#3c3050', '#564870', '#7a6a94', '#a898b8'], line: '#120e1c' };
  materials[M.lamp] = { ramp: ['#7a2a5a', '#d4488a', '#ff7ab4', '#ffc0dc', '#fff0f8'], line: '#3a1028', glow: 1 };
  const clips: PackClip[] = [
    fx('sky', { w: 480, h: 300, ax: 240, ay: 150, ticks: [1] }, (c) => backdrop(c, 0)),
    fx('hills', { w: 480, h: 130, ax: 240, ay: 0, ticks: [1] }, (c) => backdrop(c, 1)),
    fx('near', { w: 480, h: 110, ax: 240, ay: 0, ticks: [1] }, (c) => backdrop(c, 2)),
    fx('floor', { w: 480, h: 16, ax: 240, ay: 0, ticks: [1] }, (c) => floor(c)),
  ];
  return { clips, materials };
}
