import type { CharacterModel } from './model.ts';
import { type Part, Raster, type PixelFrame } from './raster.ts';
import { ChainSim, type Pose, type Skeleton, mixPose, solve } from './rig.ts';
import { type V3, add, clamp, dist, lerp3, mul, sub } from './vec.ts';

/** Output pixels per model unit. */
export const SPRITE_SCALE = 1.28;

export type Ease = 'lin' | 'in' | 'out' | 'io' | 'snap' | 'hold';

export interface Key {
  t: number;
  p: Pose;
  /** How the body arrives at this key. */
  e: Ease;
}
export const k = (t: number, p: Pose, e: Ease = 'io'): Key => ({ t, p, e });

/** Material choice for a smear. `u` crosses it (0 inner, 1 outer), `v` runs tail (0) to head (1). */
export type SmearPaint = (u: number, v: number, erode: number) => number;

export interface Smear {
  /** limb: ribbon following one socket. blade: area swept between two sockets. */
  kind: 'limb' | 'blade';
  a: string;
  b?: string;
  from: number;
  to: number;
  /** [frame start tick, how far it has broken up 0..1]. Omit to trail behind every frame in range. */
  show?: readonly (readonly [number, number])[];
  /** Trail length in ticks when `show` is omitted. */
  trail?: number;
  width?: number;
  paint: SmearPaint;
  bias?: number;
}

export interface Clip {
  id: string;
  len: number;
  loop?: boolean;
  keys: readonly Key[];
  /** Tick each drawn frame starts on. Timing is authored: holds on impact, single ticks on smears. */
  cuts: readonly number[];
  smears?: readonly Smear[];
}

export interface BakedFrame {
  ticks: number;
  /** Cropped pixels; ox/oy place the crop relative to the feet. */
  w: number;
  h: number;
  ox: number;
  oy: number;
  idx: Uint8Array;
  nx: Int8Array;
  ny: Int8Array;
  sockets: Record<string, readonly [number, number, number]>;
}

const EASE: Record<Ease, (t: number) => number> = {
  lin: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  io: (t) => t * t * (3 - 2 * t),
  snap: (t) => 1 - Math.pow(1 - t, 4),
  hold: (t) => (t >= 1 ? 1 : 0),
};

export function poseAt(c: Clip, t: number): Pose {
  const ks = c.keys;
  if (c.loop) t = ((t % c.len) + c.len) % c.len;
  if (t <= ks[0]!.t) return ks[0]!.p;
  for (let i = 1; i < ks.length; i++) {
    const b = ks[i]!;
    if (t <= b.t) {
      const a = ks[i - 1]!;
      return mixPose(a.p, b.p, EASE[b.e]((t - a.t) / Math.max(1e-6, b.t - a.t)));
    }
  }
  return ks[ks.length - 1]!.p;
}

const FX_GROUP = 19;

function drawSmear(r: Raster, m: CharacterModel, c: Clip, s: Smear, now: number): void {
  let from = s.from;
  let to = s.to;
  let erode = 0;
  if (s.show) {
    const hit = s.show.find((q) => q[0] === now);
    if (!hit) return;
    erode = hit[1];
    // Never paint motion that has not happened yet.
    to = Math.min(to, now + 0.45);
    if (to <= from) return;
  } else {
    if (now < s.from || now > s.to) return;
    to = now;
    from = Math.max(s.from, now - (s.trail ?? 4));
    if (to - from < 0.5) return;
  }
  // Sample finely in time, then re-space by distance: with snappy easing nearly all the travel happens
  // in the first instant, and the swoosh has to cover the path, not the clock.
  const fine = 90;
  const fa: V3[] = [];
  const fb: V3[] = [];
  const run: number[] = [0];
  for (let i = 0; i <= fine; i++) {
    const q = m.sockets(solve(poseAt(c, from + ((to - from) * i) / fine), m.body));
    fa.push(q[s.a]!);
    fb.push(q[s.b ?? s.a]!);
    if (i) run.push(run[i - 1]! + dist(fb[i]!, fb[i - 1]!));
  }
  const total = run[fine]!;
  if (total < 6) return;
  const n = 26;
  const A: V3[] = [];
  const B: V3[] = [];
  for (let i = 0, j = 0; i <= n; i++) {
    const want = (total * i) / n;
    while (j < fine - 1 && run[j + 1]! < want) j++;
    const span = run[j + 1]! - run[j]!;
    const f = span > 1e-6 ? clamp((want - run[j]!) / span, 0, 1) : 0;
    A.push(lerp3(fa[j]!, fa[j + 1]!, f));
    B.push(lerp3(fb[j]!, fb[j + 1]!, f));
  }
  const part: Part = { group: FX_GROUP, mat: (u, v) => s.paint(u, v, erode), noLine: true, bias: s.bias ?? 0 };
  const N: V3 = [0, 0, 1];
  if (s.kind === 'limb') {
    const w = s.width ?? 10;
    for (let i = 0; i <= n; i++) {
      const p = A[i]!;
      const d = sub(A[Math.min(n, i + 1)]!, A[Math.max(0, i - 1)]!);
      const L = Math.hypot(d[0], d[1]) || 1;
      const half = (w / 2) * Math.pow(i / n, 0.6);
      A[i] = add(p, mul([-d[1] / L, d[0] / L, 0], half));
      B[i] = add(p, mul([-d[1] / L, d[0] / L, 0], -half));
    }
  }
  for (let i = 0; i < n; i++) {
    const v0 = i / n, v1 = (i + 1) / n;
    r.quad(part, A[i]!, B[i]!, B[i + 1]!, A[i + 1]!, N, N, N, N, [0, v0, 1, v0, 1, v1, 0, v1]);
  }
}

/** Raster big enough for the widest weapon arcs; frames are cropped afterwards. */
const CELL = { w: 420, h: 340, ax: 196, ay: 290 } as const;
let shared: Raster | null = null;

export function bakeClip(m: CharacterModel, c: Clip): BakedFrame[] {
  const r = (shared ??= new Raster(CELL.w, CELL.h, CELL.ax, CELL.ay, 4, SPRITE_SCALE));
  const sim = new ChainSim(m.chains);
  const first = solve(poseAt(c, 0), m.body);
  sim.reset(first);
  const warm = c.loop ? c.len * 3 : 50;
  for (let i = 0; i < warm; i++) {
    const p = c.loop ? poseAt(c, i) : c.keys[0]!.p;
    sim.step(solve(p, m.body), p.wind);
  }
  const out: BakedFrame[] = [];
  let next = 0;
  for (let t = 0; t < c.len && next < c.cuts.length; t++) {
    const p = poseAt(c, t);
    const s = solve(p, m.body);
    sim.step(s, p.wind);
    if (t !== c.cuts[next]) continue;
    const end = c.cuts[next + 1] ?? c.len;
    out.push(draw(r, m, c, s, sim, p, t, end - t));
    next++;
  }
  return out;
}

function draw(r: Raster, m: CharacterModel, c: Clip, s: Skeleton, sim: ChainSim, p: Pose, t: number, ticks: number): BakedFrame {
  r.clear();
  m.draw(r, s, sim.points(), p);
  for (const sm of c.smears ?? []) drawSmear(r, m, c, sm, t);
  const f = r.resolve();
  m.face(f, r, s, p.face);
  const sockets: BakedFrame['sockets'] = {};
  for (const [name, v] of Object.entries(m.sockets(s))) {
    const q = r.project(v);
    sockets[name] = [Math.round((q[0] - r.ax) * 10) / 10, Math.round((r.ay - q[1]) * 10) / 10, Math.round(v[2] * SPRITE_SCALE * 10) / 10];
  }
  return { ticks, sockets, ...crop(f, CELL.ax, CELL.ay) };
}

/** Trim to content. (ax, ay) is the pixel that sits on the anchor. */
export function crop(f: Pick<PixelFrame, 'w' | 'h' | 'idx' | 'nx' | 'ny'>, ax: number, ay: number): Omit<BakedFrame, 'ticks' | 'sockets'> {
  let x0 = f.w, x1 = -1, y0 = f.h, y1 = -1;
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      if (!f.idx[y * f.w + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { w: 1, h: 1, ox: 0, oy: 0, idx: new Uint8Array(1), nx: new Int8Array(1), ny: new Int8Array(1) };
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const idx = new Uint8Array(w * h);
  const nx = new Int8Array(w * h);
  const ny = new Int8Array(w * h);
  for (let y = 0; y < h; y++) {
    const src = (y + y0) * f.w + x0;
    idx.set(f.idx.subarray(src, src + w), y * w);
    nx.set(f.nx.subarray(src, src + w), y * w);
    ny.set(f.ny.subarray(src, src + w), y * w);
  }
  return { w, h, ox: x0 - ax, oy: y0 - ay, idx, nx, ny };
}

// ---------------------------------------------------------------------------
// Smear paints
// ---------------------------------------------------------------------------

const hash = (x: number): number => {
  const v = Math.sin(x * 91.7 + 3.1) * 24634.6345;
  return v - Math.floor(v);
};

/** Hot core, coloured flame edges, tail that tears into streaks. */
export const flame = (core: number, mid: number, edge: number): SmearPaint => (u, v, erode) => {
  // Each strand of the swoosh runs out at its own point, so the tail tears instead of fading.
  const s = hash(Math.floor(u * 6));
  if (v < 0.04 + erode * 0.62 + s * (0.34 + erode * 0.3)) return 0;
  if (erode > 0.35 && hash(Math.floor(u * 6) * 7 + Math.floor(v * 9)) < erode * 0.45) return 0;
  const c = Math.abs(u - 0.5) * 2;
  return c < 0.4 * v * (1 - erode * 0.6) ? core : c < 0.74 ? mid : edge;
};

/** Dry-brush ink: each bristle row runs out at its own point; wet leading edge. */
export const inkBrush = (ink: number, rim: number): SmearPaint => (u, v, erode) => {
  const s = hash(Math.floor(u * 15));
  const run = erode * 0.8 + (1 - erode * 0.5) * (0.06 + 0.62 * s * (1.15 - u));
  if (v < run) return 0;
  if (erode < 0.4 && u > 0.93) return rim;
  return v > 0.965 && erode < 0.3 ? rim : ink;
};
