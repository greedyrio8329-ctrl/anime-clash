import type { Material } from '../../../src/shared/palette.ts';
import type { PackClip } from '../lib/atlas.ts';
import { SHADE, packIndex } from '../lib/raster.ts';
import { type FxCanvas, fx, hash, mix, noise, out } from './canvas.ts';
import { F, fxMaterials } from './materials.ts';
import { serpentClip } from './serpent.ts';

const { DEEP, DARK, MID, LIGHT, SPEC, GLOW, LINE } = SHADE;
const TAU = Math.PI * 2;

/** Pointed petals flying out from the centre; the building block of most impacts. */
function petals(c: FxCanvas, n: number, seed: number, len: number, p: number, w: number, mat: number, squash = 1): void {
  for (let i = 0; i < n; i++) {
    const a = ((i + (hash(i, seed) - 0.5) * 0.7) / n) * TAU;
    const L = len * (0.62 + 0.38 * hash(i, seed, 2));
    const head = L * out(p * 1.05 + 0.18, 3);
    const tail = L * out(p * 1.15 - 0.12, 2) * 0.96;
    const k = w * (1 - p) * (0.7 + 0.5 * hash(i, seed, 3));
    const ca = Math.cos(a), sa = Math.sin(a) * squash;
    if (head - tail < 1) continue;
    const m = mix(tail, head, 0.42);
    c.taper(ca * tail, sa * tail, ca * m, sa * m, 0.3, k, mat, p < 0.45 ? LIGHT : MID);
    c.taper(ca * m, sa * m, ca * head, sa * head, k, 0.2, mat, p < 0.45 ? LIGHT : MID);
    if (p < 0.6) c.taper(ca * mix(tail, m, 0.6), sa * mix(tail, m, 0.6), ca * mix(m, head, 0.6), sa * mix(m, head, 0.6), k * 0.45, 0.2, mat, SPEC);
  }
}
const embers = (c: FxCanvas, n: number, seed: number, len: number, p: number, mat: number, drop = 0): void => {
  for (let i = 0; i < n; i++) {
    const a = hash(i, seed, 5) * TAU;
    const L = len * (0.5 + 0.6 * hash(i, seed, 6)) * out(p + 0.1, 2);
    const life = 0.55 + 0.45 * hash(i, seed, 7);
    if (p > life) continue;
    const s = p < life * 0.6 ? 2 : 1;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) c.put(Math.cos(a) * L + x, Math.sin(a) * L - drop * p * p + y, mat, p < life * 0.5 ? SPEC : p < life * 0.8 ? LIGHT : MID);
  }
};

/** Dry-brush stroke along a path: bristle streaks open up toward the tail, wet edge at the head. */
function brush(c: FxCanvas, path: readonly (readonly [number, number, number])[], from: number, to: number, seed: number, mat: number, dry: number, rim = true): void {
  const seg: number[] = [0];
  for (let i = 1; i < path.length; i++) seg.push(seg[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]));
  const total = seg[seg.length - 1]!;
  c.each((x, y) => {
    let best = 1e9, bs = 0, bu = 0;
    for (let i = 1; i < path.length; i++) {
      const [ax, ay, aw] = path[i - 1]!;
      const [bx, by, bw] = path[i]!;
      const dx = bx - ax, dy = by - ay;
      const L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
      const w = mix(aw, bw, t);
      const d = Math.hypot(x - ax - dx * t, y - ay - dy * t) / Math.max(0.6, w);
      if (d < best) {
        best = d;
        bs = (seg[i - 1]! + Math.sqrt(L2) * t) / total;
        bu = (((x - ax) * -dy + (y - ay) * dx) / Math.sqrt(L2)) / Math.max(0.6, w);
      }
    }
    const edge = 1 + (noise(x * 0.22, y * 0.22, seed) - 0.5) * 0.24;
    if (best > edge || bs > to || bs < from) return 0;
    const row = hash(Math.floor((bu + 1) * 6.5), seed);
    if (bs > 0.12 && row < dry * mix(0.25, 1, bs) && noise(bs * 26, row * 40, seed + 9) < 0.72) return 0;
    if (rim && best > edge - 0.16) return packIndex(mat, LINE);
    return packIndex(mat, best < 0.42 && row > 0.72 ? LIGHT : row > 0.5 ? MID : DARK);
  });
}

/** The eight strokes of the character for "eternity"; [x, y, half width] in a 190 px square. */
const S = 1.5;
const STROKES: readonly (readonly (readonly [number, number, number])[])[] = [
  [[-8, 58, 3], [2, 50, 6.5], [9, 42, 4]],
  [[-22, 27, 5], [-6, 29, 3.6], [8, 30, 5]],
  [[5, 32, 5.4], [5, 0, 4.6], [5, -50, 5.4]],
  [[6, -50, 5], [-4, -46, 4], [-17, -34, 0.8]],
  [[-54, 7, 4.6], [-38, 9, 3.4], [-15, 14, 4.4]],
  [[-14, 14, 5], [-24, -8, 4.2], [-40, -28, 2.6], [-56, -40, 0.6]],
  [[44, 30, 4.6], [30, 18, 3], [12, 8, 0.8]],
  [[9, 7, 2], [26, -14, 4.6], [46, -34, 8], [64, -42, 0.8]],
].map((s) => s.map(([x, y, w]) => [x! * S, y! * S, w! * S] as const));

/** Red square seal carrying the same character. */
function seal(c: FxCanvas, size: number, p: number, mat: number): void {
  const h = size / 2;
  c.each((x, y) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    const wear = noise(x * 0.35 + 9, y * 0.35, 4);
    if (Math.max(ax, ay) > h - (wear < 0.22 ? 1.5 : 0)) return 0;
    if (p > 0.55 && noise(x * 0.16, y * 0.16, 8) < (p - 0.55) * 2.3) return 0;
    const m = Math.max(ax, ay);
    if (m > h * 0.86 || (m < h * 0.76 && !glyph((x / h) * 118, (y / h) * 118))) return packIndex(mat, p < 0.25 ? SPEC : wear > 0.6 ? LIGHT : MID);
    return p < 0.12 ? packIndex(mat, GLOW) : packIndex(mat, DEEP);
  });
}
function glyph(x: number, y: number): boolean {
  for (const s of STROKES) {
    for (let i = 1; i < s.length; i++) {
      const [ax, ay, aw] = s[i - 1]!;
      const [bx, by, bw] = s[i]!;
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < mix(aw, bw, t) * 1.25) return true;
    }
  }
  return false;
}

/** Ink splash: lobes with a wet rim, breaking into drops. */
function splash(c: FxCanvas, R: number, p: number, seed: number, squash = 1): void {
  const grow = out(p * 1.5 + 0.18, 3);
  c.each((x, y0) => {
    const y = y0 / squash;
    const a = Math.atan2(y, x), r = Math.hypot(x, y);
    const lobes = 0.5 + 0.5 * Math.sin(a * 5 + seed) * Math.sin(a * 9 + seed * 2.3);
    const e = R * grow * (0.42 + 0.55 * lobes * noise(Math.cos(a) * 3 + seed, Math.sin(a) * 3, seed));
    const hole = R * out(p * 1.4 - 0.45, 2) * (0.7 + 0.3 * noise(a * 2, p * 3, seed + 1));
    if (r > e || r < hole) return 0;
    return r > e - 1.6 || (hole > 2 && r < hole + 1.2) ? packIndex(F.ink, LINE) : packIndex(F.ink, noise(x * 0.12, y * 0.12, seed) > 0.62 ? LIGHT : MID);
  });
  for (let i = 0; i < 16; i++) {
    const a = hash(i, seed, 21) * TAU;
    const d = R * (0.5 + 0.75 * hash(i, seed, 22)) * out(p * 1.2 + 0.1, 2);
    const s = (1 - p) * (1.5 + 4.5 * hash(i, seed, 23));
    if (s < 0.8) continue;
    const x = Math.cos(a) * d, y = Math.sin(a) * d * squash - 22 * p * p;
    c.disc(x, y, s + 1, F.ink, LINE);
    c.disc(x, y, s, F.ink, MID);
  }
}

function smokeRing(c: FxCanvas, n: number, seed: number, R: number, p: number, size: number, mat: number, squash = 1, up = 0): void {
  for (let i = 0; i < n; i++) {
    const a = ((i + hash(i, seed) * 0.8) / n) * TAU;
    const d = R * out(p + 0.12, 2) * (0.6 + 0.5 * hash(i, seed, 2));
    const r = size * (0.6 + 0.6 * hash(i, seed, 3)) * Math.sin(Math.min(1, p * 1.1 + 0.28) * Math.PI) ** 0.7;
    if (r > 1) c.puff(Math.cos(a) * d, Math.sin(a) * d * squash + up * p + r * 0.4, r, mat, i % 3 ? MID : LIGHT);
  }
}

export function bakeEffects(): { clips: PackClip[]; materials: (Material | null)[] } {
  const G = F.gold;
  const clips: PackClip[] = [
    // ---- Shared impacts ----------------------------------------------------
    fx('spark', { w: 96, h: 96, ticks: [1, 2, 2, 2, 2, 2, 2] }, (c, p, i) => {
      if (i === 0) {
        c.disc(0, 0, 11, G, GLOW);
        for (const a of [0.3, 1.9, 3.5, 5]) c.taper(0, 0, Math.cos(a) * 40, Math.sin(a) * 40, 5, 0.3, G, SPEC);
        return;
      }
      petals(c, 7, 3, 42, p, 5, G);
      if (i < 3) c.disc(0, 0, 13 - i * 4, G, GLOW);
      embers(c, 8, 4, 40, p, G, 8);
    }),
    fx('burst', { w: 168, h: 168, ticks: [2, 2, 2, 2, 2, 2, 3, 3, 3, 3] }, (c, p, i) => {
      if (i === 0) {
        c.disc(0, 0, 25, G, GLOW);
        petals(c, 6, 9, 72, 0.12, 9, G);
        c.disc(0, 0, 21, G, GLOW);
        return;
      }
      smokeRing(c, 9, 5, 46, p, 13, F.smoke);
      petals(c, 13, 7, 78, p, 8, G);
      petals(c, 8, 12, 46, p, 6, G);
      if (i < 4) c.disc(0, 0, 25 - i * 6, G, GLOW);
      embers(c, 26, 8, 80, p, G, 16);
    }),
    fx('ring', { w: 200, h: 200, ticks: [1, 1, 2, 2, 2, 2, 3] }, (c, p) => {
      const R = 14 + 80 * out(p, 3);
      c.ring(R, R, Math.max(1.2, 11 * (1 - p)), G, p < 0.35 ? SPEC : LIGHT, (a) => noise(a * 4 + 9, 0, 2) > p * 0.85 - 0.1);
    }),
    fx('quake', { w: 240, h: 90, ticks: [1, 2, 2, 2, 2, 3, 3] }, (c, p) => {
      const R = 22 + 92 * out(p, 3);
      c.ring(R, R * 0.3, Math.max(1.4, 14 * (1 - p)), G, p < 0.35 ? SPEC : LIGHT, (a) => noise(a * 5 + 9, 1, 3) > p * 0.8 - 0.1);
    }),
    fx('dust', { w: 150, h: 60, ay: 50, ticks: [2, 2, 3, 3, 3, 4, 4, 4] }, (c, p) => {
      for (let i = 0; i < 10; i++) {
        const s = i % 2 ? 1 : -1;
        const d = s * (8 + 54 * out(p + 0.08, 2) * (0.45 + 0.6 * hash(i, 31)));
        const r = (4 + 7 * hash(i, 32)) * Math.sin(Math.min(1, p + 0.25) * Math.PI) ** 0.8;
        if (r > 1) c.puff(d, 2 + r * 0.7 + 10 * p * hash(i, 33), r, F.dust, i % 3 ? MID : LIGHT);
      }
    }),
    fx('step', { w: 60, h: 40, ay: 32, ticks: [2, 2, 3, 3, 4, 4] }, (c, p) => {
      for (let i = 0; i < 5; i++) {
        const r = (2.5 + 4 * hash(i, 41)) * Math.sin(Math.min(1, p + 0.25) * Math.PI);
        if (r > 0.9) c.puff(-4 - 20 * out(p, 2) * hash(i, 42) + i * 2, 1 + r * 0.7 + 7 * p * hash(i, 43), r, F.dust);
      }
    }),
    fx('smoke', { w: 80, h: 90, ay: 60, ticks: [3, 3, 3, 4, 4, 4, 5, 5] }, (c, p) => smokeRing(c, 7, 51, 18, p, 14, F.smoke, 0.8, 24)),
    fx('guard', { w: 90, h: 130, ticks: [1, 2, 2, 2, 2, 2] }, (c, p, i) => {
      c.each((x, y) => {
        const d = Math.hypot((x + 20) / 44, y / 56);
        const th = 0.16 * (1 - p) + 0.03;
        if (x < -4 || Math.abs(d - 0.92 - p * 0.1) > th) return 0;
        if (((Math.floor((y + 80) / 7) + i) % 3 === 0 && p > 0.3) || noise(y * 0.2, i, 6) < p * 0.7) return 0;
        return packIndex(F.cyan, Math.abs(d - 0.92 - p * 0.1) < th * 0.4 ? SPEC : LIGHT);
      });
      if (i < 3) petals(c, 5, 61, 34, p, 4, F.cyan);
    }),
    fx('parry', { w: 190, h: 190, ticks: [2, 2, 2, 2, 2, 3, 3, 3] }, (c, p, i) => {
      const R = 20 + 66 * out(p, 3);
      c.ring(R, R, Math.max(1.3, 9 * (1 - p)), F.cyan, i < 3 ? SPEC : LIGHT);
      const L = 92 * out(p + 0.25, 3), k = 6 * (1 - p);
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) c.taper(Math.cos(a) * L * p, Math.sin(a) * L * p, Math.cos(a) * L, Math.sin(a) * L, k, 0.2, F.white, GLOW);
      if (i < 3) c.disc(0, 0, 16 - i * 5, F.white, GLOW);
    }),
    fx('clash', { w: 230, h: 150, ticks: [2, 2, 2, 2, 2, 3, 3, 3] }, (c, p, i) => {
      petals(c, 16, 71, 106, p, 7, F.gold, 0.55);
      petals(c, 9, 72, 60, p, 6, F.white, 0.8);
      if (i < 3) c.disc(0, 0, 22 - i * 6, F.white, GLOW);
      embers(c, 22, 73, 96, p, F.gold, 20);
    }),

    // ---- Tenka: fire and fireworks -------------------------------------------
    fx('jet', { w: 110, h: 56, ax: 92, ticks: [2, 2, 2, 2, 2, 3, 3] }, (c, p, i) => {
      const L = 74 * out(p + 0.35, 2);
      for (let k = 0; k < 7; k++) {
        const y = (hash(k, i, 81) - 0.5) * 20 * (1 - p * 0.4);
        const s = L * (0.5 + 0.5 * hash(k, i, 82));
        const r = 8 * (1 - p) * (0.5 + 0.5 * hash(k, 83));
        c.taper(-6 - L * p * 0.7, y * 0.5, -6 - s, y * 1.5, r, 0.3, F.fire, k < 3 ? MID : LIGHT);
      }
      if (p < 0.6) c.taper(-4, 0, -L * 0.6, 0, 6 * (1 - p), 0.3, F.fire, GLOW);
      smokeRing(c, 4, 84, 20, p, 7, F.smoke, 0.6);
    }),
    fx('muzzle', { w: 150, h: 120, ax: 30, ticks: [1, 2, 2, 2, 3, 3, 4] }, (c, p, i) => {
      smokeRing(c, 7, 91, 28, p, 13, F.smoke, 0.8, 8);
      for (let k = 0; k < 7; k++) {
        const a = 0.55 + (k - 3) * 0.24;
        const L = (k === 3 ? 100 : 62) * out(p + 0.3, 3);
        c.taper(Math.cos(a) * L * p, Math.sin(a) * L * p, Math.cos(a) * L, Math.sin(a) * L, 9 * (1 - p), 0.3, F.fire, k % 2 ? LIGHT : SPEC);
      }
      if (i < 2) c.disc(4, 3, 16 - i * 5, F.fire, GLOW);
    }),
    fx('shell', { w: 56, h: 56, ticks: [2, 2, 2, 2, 2, 2, 2, 2], loop: true }, (c, p) => {
      const a = -p * TAU;
      const fxx = Math.cos(a + 1.2), fyy = Math.sin(a + 1.2);
      for (let k = 0; k < 5; k++) {
        const b = a + 1.2 + (hash(k, Math.round(p * 8), 95) - 0.5) * 1.6;
        c.taper(fxx * 15, fyy * 15, fxx * 15 + Math.cos(b) * (6 + 7 * hash(k, 96)), fyy * 15 + Math.sin(b) * 9, 1.8, 0.2, F.gold, SPEC);
      }
      c.taper(fxx * 8, fyy * 8, fxx * 15, fyy * 15, 1.4, 1, F.dust, LIGHT);
      c.puff(0, 0, 10.4, F.shell);
      c.each((x, y) => {
        const r = Math.hypot(x, y);
        if (r > 10.4) return 0;
        const s = x * Math.cos(a) + y * Math.sin(a);
        return r > 9.4 ? packIndex(F.shell, LINE) : Math.abs(s) < 2 ? packIndex(F.paper, MID) : Math.abs(s) < 3 ? packIndex(F.seal, DARK) : 0;
      });
    }),
    fx('fuse', { w: 30, h: 30, ticks: [2, 2, 2, 2, 2, 2], loop: true }, (c, _p, i) => {
      for (let k = 0; k < 6; k++) {
        const a = hash(k, i, 101) * TAU;
        const L = 5 + 8 * hash(k, i, 102);
        c.taper(0, 0, Math.cos(a) * L, Math.sin(a) * L, 1.2, 0.2, F.gold, k % 2 ? LIGHT : SPEC);
      }
      c.disc(0, 0, 2.6, F.gold, GLOW);
    }),
    fx('shellburst', { w: 260, h: 250, ticks: [2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4] }, (c, p, i) => {
      if (i === 0) {
        c.disc(0, 0, 44, G, GLOW);
        return;
      }
      smokeRing(c, 11, 111, 60, p, 19, F.smoke, 0.9, 14);
      const drop = 34 * p * p;
      for (const [n, L, seed, k] of [[20, 118, 112, 4.4], [13, 74, 113, 5]] as const) {
        for (let j = 0; j < n; j++) {
          const a = ((j + (hash(j, seed) - 0.5) * 0.5) / n) * TAU;
          const R = L * (0.82 + 0.2 * hash(j, seed, 2));
          const h = R * out(p * 1.1 + 0.16, 3), t = R * out(p * 1.05 - 0.06, 2) * 0.92;
          const w = k * (1 - p) + 0.4;
          const d0 = drop * 0.5, d1 = drop;
          c.taper(Math.cos(a) * t, Math.sin(a) * t - d0, Math.cos(a) * h, Math.sin(a) * h - d1, 0.3, w, G, p < 0.5 ? LIGHT : MID);
          if (p < 0.85) c.disc(Math.cos(a) * h, Math.sin(a) * h - d1, w * 0.85, G, SPEC);
        }
      }
      if (i < 4) c.disc(0, 0, 44 - i * 10, G, GLOW);
      embers(c, 44, 114, 120, p, G, 40);
    }),

    // ---- Sumi: ink -----------------------------------------------------------
    fx('inkcut', { w: 170, h: 110, ticks: [1, 2, 2, 2, 2, 3, 3] }, (c, p, i) => {
      const path = [[-72, -30, 1], [-34, -8, 6], [6, 8, 10], [44, 17, 7], [76, 21, 0.6]] as const;
      brush(c, path, out(p * 1.2 - 0.25, 2) * 0.9, i === 0 ? 0.6 : 1.01, 121, F.ink, 0.25 + p * 0.75);
      if (i < 3) petals(c, 5, 122, 34, p, 4, F.cyan);
      embers(c, 9, 123, 60, p, F.cyan, 14);
    }),
    fx('inkburst', { w: 210, h: 190, ticks: [2, 2, 2, 2, 3, 3, 3, 3, 4] }, (c, p, i) => {
      splash(c, 88, p, 131);
      if (i < 3) {
        petals(c, 8, 132, 72, p, 6, F.cyan);
        c.disc(0, 0, 20 - i * 6, F.white, GLOW);
      }
    }),
    fx('inkslam', { w: 230, h: 120, ay: 96, ticks: [2, 2, 2, 3, 3, 3, 4, 4] }, (c, p) => {
      splash(c, 100, p, 141, 0.26);
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 19 * out(p + 0.3, 2);
        const h = 66 * Math.sin(Math.min(1, p * 1.15 + 0.16) * Math.PI) * (0.4 + 0.7 * hash(i, 142));
        if (h > 4) {
          c.taper(x, 0, x * 1.25, h, 5.4 * (1 - p * 0.6) + 1, 1.2, F.ink, LINE);
          c.taper(x, 0, x * 1.25, h - 1, 4.4 * (1 - p * 0.6), 0.3, F.ink, i % 3 ? MID : LIGHT);
        }
      }
    }),
    fx('vanish', { w: 130, h: 190, ay: 170, ticks: [2, 2, 2, 3, 3, 3, 4, 4] }, (c, p) => {
      for (let i = 0; i < 15; i++) {
        const y = 8 + i * 9.4 + 26 * p * hash(i, 151);
        const x = Math.sin(i * 0.9 + p * 5) * (10 + 22 * p) + (hash(i, 152) - 0.5) * 18;
        const w = 17 * (1 - p) * (0.5 + 0.6 * hash(i, 153));
        if (w < 1) continue;
        c.taper(x - 16, y - 4, x + 16, y + 5, 0.4, w * 0.5 + 1, F.ink, LINE);
        c.taper(x - 15, y - 4, x + 15, y + 5, 0.3, w * 0.5, F.ink, i % 3 ? MID : DARK);
      }
    }),
    fx('stroke', { w: 90, h: 130, ticks: [3, 3, 3, 3, 3, 3, 3, 3], loop: true }, (c, p, i) => {
      c.each((x, y) => {
        const yy = y / 54;
        if (Math.abs(yy) > 1) return 0;
        const lead = 30 * Math.sqrt(1 - yy * yy) - 8;
        const back = lead - (30 * (1 - yy * yy) + 5) - 20 * noise(y * 0.3, i * 0.9 + x * 0.02, 161) * (1 - yy * yy);
        if (x > lead || x < back) return 0;
        if (x > lead - 2.4) return packIndex(F.white, GLOW);
        if (x > lead - 5) return packIndex(F.cyan, LIGHT);
        const row = hash(Math.floor(y / 3), 162);
        const s = (lead - x) / Math.max(1, lead - back);
        if (s > 0.42 && ((s * 3 + row * 5 + p * 2) % 1) < s * 0.62) return 0;
        return packIndex(F.ink, row > 0.68 ? LIGHT : MID);
      });
    }),
    fx('thorns', { w: 120, h: 190, ay: 176, ticks: [1, 2, 2, 3, 3, 3, 3, 3, 3] }, (c, p) => {
      const up = p < 0.3 ? out(p / 0.3, 3) : 1 - Math.pow((p - 0.3) / 0.7, 3);
      for (const [x, lean, h, w] of [[-34, -15, 84, 7], [32, 17, 92, 7], [-14, -5, 138, 9], [15, 5, 154, 10], [0, 0, 112, 9]] as const) {
        const H = h * up;
        if (H < 3) continue;
        c.taper(x, -2, x + lean * up, H, w + 1, 0.6, F.ink, LINE);
        c.taper(x, -2, x + lean * up, H - 2, w, 0.2, F.ink, MID);
        c.taper(x - w * 0.3, 0, x + lean * up, H - 6, w * 0.3, 0.2, F.ink, LIGHT);
      }
      c.disc(0, 0, 44, F.ink, LINE, 0.2);
      c.disc(0, 0, 42, F.ink, DARK, 0.2);
      embers(c, 14, 171, 70, p, F.cyan, 10);
    }),
    fx('pool', { w: 130, h: 50, ticks: [6, 6, 6, 6, 6, 6, 6, 6], loop: true }, (c, p) => {
      c.each((x, y) => {
        const a = Math.atan2(y * 3.1, x);
        const r = Math.hypot(x, y * 3.1);
        const R = 47 + 5 * Math.sin(a * 3 + p * TAU) + 4 * Math.sin(a * 5 - p * TAU) + 5 * (hash(Math.floor((a + 4) * 4), 181) - 0.5);
        if (r > R) return 0;
        if (r > R - 2.6) return packIndex(F.ink, LINE);
        return packIndex(F.ink, noise(x * 0.08 + Math.cos(p * TAU), y * 0.3 + Math.sin(p * TAU), 182) > 0.66 ? SPEC : r > R - 7 ? MID : DARK);
      });
    }),
    fx('poolborn', { w: 130, h: 50, ticks: [2, 2, 3, 3, 3] }, (c, p) => {
      const R = 47 * out(p + 0.2, 2);
      c.disc(0, 0, R, F.ink, LINE, 0.32);
      c.disc(0, 0, Math.max(1, R - 2.4), F.ink, DARK, 0.32);
    }),
    fx('seal', { w: 80, h: 80, ticks: [2, 2, 4, 5, 5, 3, 3, 3, 3] }, (c, p, i) => seal(c, i === 0 ? 70 : i === 1 ? 52 : 46, p, F.seal)),
    fx('bigseal', { w: 230, h: 230, ticks: [2, 2, 3, 5, 6, 6, 4, 4, 4, 4, 4] }, (c, p, i) => seal(c, i === 0 ? 226 : i === 1 ? 190 : 176, p, F.seal)),
    fx('inkwave', { w: 380, h: 170, ax: 40, ay: 150, ticks: [2, 2, 2, 2, 3, 3, 3, 4, 4] }, (c, p) => {
      const L = 320 * out(p * 1.3 + 0.12, 2);
      c.each((x, y) => {
        if (x < 0 || x > L || y < -8) return 0;
        const s = x / 320;
        const crest = (34 + 92 * Math.sin(Math.min(1, s * 1.1 + 0.1) * Math.PI)) * Math.sin(Math.min(1, p * 1.1 + 0.3) * Math.PI) ** 0.6;
        const e = crest * (0.62 + 0.5 * noise(x * 0.045 - p * 5, 3, 191)) - 5 * Math.sin(x * 0.2 + p * 14);
        if (y > e) return 0;
        if (y > e - 2.4) return packIndex(F.white, GLOW);
        if (p > 0.45 && noise(x * 0.05, y * 0.09, 192) < (p - 0.45) * 1.7) return 0;
        const f = noise(x * 0.06 - p * 6, y * 0.13, 193);
        return packIndex(F.ink, f > 0.66 ? LIGHT : f > 0.36 ? MID : DARK);
      });
    }),
    ...STROKES.map((s, n) => fx(`stroke${n}`, { w: 220, h: 220, ticks: [2, 2, 2, 60] }, (c, _p, i) => brush(c, s, 0, [0.45, 0.8, 1.01, 1.01][i]!, 201 + n, F.ink, i === 3 ? 0.36 : 0.12))),
    fx('eternity', { w: 260, h: 260, ticks: [3, 3, 3, 3, 3, 4, 4, 4, 4, 4] }, (c, p, i) => {
      c.each((x, y) => {
        const k = 1 + p * 0.14;
        if (!glyph(x / k, y / k)) return 0;
        if (i > 2 && noise(x * 0.13, y * 0.13, 211) < (p - 0.25) * 1.35) return 0;
        return packIndex(i < 2 ? F.white : F.seal, i < 2 ? GLOW : p < 0.6 ? LIGHT : MID);
      });
      if (i > 1) embers(c, 60, 212, 126, p, F.seal, 26);
    }),
    serpentClip(),
  ];
  return { clips, materials: fxMaterials() };
}
