import type { PackClip } from '../lib/atlas.ts';
import { type BakedFrame, crop } from '../lib/clip.ts';
import { packIndex } from '../lib/raster.ts';

/** Repeatable noise. */
export const hash = (x: number, y = 0, z = 0): number => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 0x5bd1e995)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const noise = (x: number, y: number, z = 0): number => {
  const X = Math.floor(x), Y = Math.floor(y);
  const s = (t: number): number => t * t * (3 - 2 * t);
  const fx = s(x - X), fy = s(y - Y);
  const a = hash(X, Y, z), b = hash(X + 1, Y, z), c = hash(X, Y + 1, z), d = hash(X + 1, Y + 1, z);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
export const out = (t: number, n = 2): number => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), n);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Hard-edged drawing surface for effect frames. Origin at the anchor, x right, y up. */
export class FxCanvas {
  readonly idx: Uint8Array;
  readonly nx: Int8Array;
  readonly ny: Int8Array;
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  constructor(w: number, h: number, ax: number, ay: number) {
    this.w = w;
    this.h = h;
    this.ax = ax;
    this.ay = ay;
    this.idx = new Uint8Array(w * h);
    this.nx = new Int8Array(w * h);
    this.ny = new Int8Array(w * h);
  }

  put(x: number, y: number, mat: number, tone: number, nx = 0, ny = 0): void {
    const X = Math.floor(x + this.ax);
    const Y = Math.floor(this.ay - y);
    if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return;
    const i = Y * this.w + X;
    this.idx[i] = mat ? packIndex(mat, tone) : 0;
    this.nx[i] = Math.round(nx * 127);
    this.ny[i] = Math.round(ny * 127);
  }

  /** Visit every pixel centre. Return 0 to leave it, -1 to erase it, or a packed index. */
  each(fn: (x: number, y: number) => number): void {
    for (let Y = 0; Y < this.h; Y++) {
      for (let X = 0; X < this.w; X++) {
        const v = fn(X + 0.5 - this.ax, this.ay - Y - 0.5);
        if (v) this.idx[Y * this.w + X] = v < 0 ? 0 : v;
      }
    }
  }

  disc(cx: number, cy: number, r: number, mat: number, tone: number, squash = 1): void {
    for (let y = -r * squash; y <= r * squash; y++) {
      for (let x = -r; x <= r; x++) if (x * x + (y * y) / (squash * squash) <= r * r) this.put(cx + x, cy + y, mat, tone);
    }
  }

  /** Lit ball: smoke, foam and debris pick up the scene's lights. */
  puff(cx: number, cy: number, r: number, mat: number, tone = 3): void {
    for (let y = Math.floor(-r); y <= r; y++) {
      for (let x = Math.floor(-r); x <= r; x++) {
        const d = (x * x + y * y) / (r * r);
        if (d > 1) continue;
        this.put(cx + x, cy + y, mat, d > 0.82 && y < 0 ? tone - 1 : tone, (x / r) * 0.92, (y / r) * 0.92);
      }
    }
  }

  /** Line whose half-width runs from w0 to w1. */
  taper(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, mat: number, tone: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.6));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const r = mix(w0, w1, t);
      const x = mix(x0, x1, t), y = mix(y0, y1, t);
      if (r < 0.75) this.put(x, y, mat, tone);
      else this.disc(x, y, r, mat, tone);
    }
  }

  ring(rx: number, ry: number, th: number, mat: number, tone: number, keep: (a: number) => boolean = () => true, cx = 0, cy = 0): void {
    this.each((x, y) => {
      const X = (x - cx) / rx, Y = (y - cy) / ry;
      const d = Math.hypot(X, Y);
      const t = th / Math.max(rx, ry);
      return d <= 1 && d >= 1 - t && keep(Math.atan2(Y, X)) ? packIndex(mat, tone) : 0;
    });
  }

  /** Add a contour around everything drawn so far. */
  outline(mat: number, tone: number): void {
    const src = this.idx.slice();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        if (src[i]) continue;
        if ((x > 0 && src[i - 1]) || (x < this.w - 1 && src[i + 1]) || (y > 0 && src[i - this.w]) || (y < this.h - 1 && src[i + this.w])) this.idx[i] = packIndex(mat, tone);
      }
    }
  }
}

export interface FxSpec {
  w: number;
  h: number;
  /** Anchor inside the cell; centre by default. */
  ax?: number;
  ay?: number;
  /** Ticks each frame lasts. */
  ticks: readonly number[];
  loop?: boolean;
}

/** Draw one effect. `p` runs 0..1 across its frames, `i` is the frame number. */
export function fx(id: string, s: FxSpec, draw: (c: FxCanvas, p: number, i: number) => void): PackClip {
  const n = s.ticks.length;
  const frames: BakedFrame[] = s.ticks.map((ticks, i) => {
    const c = new FxCanvas(s.w, s.h, s.ax ?? s.w / 2, s.ay ?? s.h / 2);
    draw(c, s.loop ? i / n : i / Math.max(1, n - 1), i);
    return { ticks, sockets: {}, ...crop(c, c.ax, c.ay) };
  });
  return { id, loop: !!s.loop, frames };
}
