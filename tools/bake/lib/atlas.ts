import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type { Material } from '../../../src/shared/palette.ts';
import type { AtlasMeta, ClipMeta } from '../../../src/shared/atlas.ts';
import type { BakedFrame } from './clip.ts';

/** A clip ready to pack. */
export interface PackClip {
  id: string;
  loop: boolean;
  frames: BakedFrame[];
}

const WIDTH = 4096;
const PAD = 1;

/** Skyline packer: places each rectangle at the lowest spot it fits. */
class Skyline {
  private nodes: { x: number; y: number; w: number }[] = [{ x: 0, y: 0, w: WIDTH }];
  height = 0;

  place(w: number, h: number): [number, number] {
    let best = -1;
    let bestY = Infinity;
    for (let i = 0; i < this.nodes.length; i++) {
      const y = this.fit(i, w);
      if (y >= 0 && y < bestY) {
        bestY = y;
        best = i;
      }
    }
    if (best < 0) throw new Error(`Frame ${w}px wide does not fit the ${WIDTH}px atlas`);
    const x = this.nodes[best]!.x;
    this.nodes.splice(best, 0, { x, y: bestY + h, w });
    let cut = x + w;
    for (let i = best + 1; i < this.nodes.length; ) {
      const n = this.nodes[i]!;
      if (n.x >= cut) break;
      const over = cut - n.x;
      if (over >= n.w) this.nodes.splice(i, 1);
      else {
        n.x += over;
        n.w -= over;
        cut = n.x;
        break;
      }
    }
    for (let i = 0; i < this.nodes.length - 1; ) {
      if (this.nodes[i]!.y === this.nodes[i + 1]!.y) {
        this.nodes[i]!.w += this.nodes[i + 1]!.w;
        this.nodes.splice(i + 1, 1);
      } else i++;
    }
    this.height = Math.max(this.height, bestY + h);
    return [x, bestY];
  }

  private fit(i: number, w: number): number {
    if (this.nodes[i]!.x + w > WIDTH) return -1;
    let y = 0;
    let left = w;
    for (let k = i; left > 0; k++) {
      const n = this.nodes[k];
      if (!n) return -1;
      y = Math.max(y, n.y);
      left -= n.w;
    }
    return y;
  }
}

const nib = (n: number): number => Math.max(0, Math.min(15, Math.round((n / 127) * 7.5 + 7.5)));

/**
 * Pack clips into one atlas. Pixels are two planes, palette index then packed normal, gzipped.
 * Identical drawings are stored once.
 */
export function packAtlas(
  id: string, clips: readonly PackClip[], materials: readonly (Material | null)[], alt: readonly (Material | null)[] = [],
): { meta: AtlasMeta; bytes: Buffer; pixels: Uint8Array; h: number } {
  const unique = new Map<string, { f: BakedFrame; n: number }>();
  const order: { f: BakedFrame; n: number }[] = [];
  const names = [...new Set(clips.flatMap((c) => c.frames.flatMap((f) => Object.keys(f.sockets))))];
  const outClips: Record<string, ClipMeta> = {};
  for (const c of clips) {
    const f: number[] = [];
    const t: number[] = [];
    const s: number[] = [];
    let tick = 0;
    for (const fr of c.frames) {
      const key = createHash('sha1').update(fr.idx).update(new Uint8Array(fr.nx.buffer)).update(`${fr.w},${fr.ox},${fr.oy}`).digest('hex');
      let u = unique.get(key);
      if (!u) {
        u = { f: fr, n: order.length };
        unique.set(key, u);
        order.push(u);
      }
      f.push(u.n);
      t.push(tick);
      tick += fr.ticks;
      for (const n of names) s.push(...(fr.sockets[n] ?? [0, 0, 0]));
    }
    outClips[c.id] = { len: tick, loop: c.loop, f, t, s };
  }
  const sky = new Skyline();
  const rects: number[][] = new Array(order.length);
  for (const u of order.slice().sort((a, b) => b.f.h - a.f.h || b.f.w - a.f.w)) {
    const [x, y] = sky.place(u.f.w + PAD, u.f.h + PAD);
    rects[u.n] = [x, y, u.f.w, u.f.h, u.f.ox, u.f.oy];
  }
  const h = Math.ceil(sky.height / 4) * 4;
  if (h > 8192) throw new Error(`${id}: atlas is ${h}px tall; the limit is 8192`);
  const pixels = new Uint8Array(WIDTH * h * 2);
  const plane = WIDTH * h;
  for (const u of order) {
    const [x, y] = rects[u.n] as [number, number];
    for (let r = 0; r < u.f.h; r++) {
      for (let c = 0; c < u.f.w; c++) {
        const i = r * u.f.w + c;
        const o = (y + r) * WIDTH + x + c;
        const v = u.f.idx[i]!;
        pixels[o] = v;
        if (v) pixels[plane + o] = (nib(u.f.nx[i]!) << 4) | nib(u.f.ny[i]!);
      }
    }
  }
  const mats = (m: readonly (Material | null)[]): (Material | null)[] => Array.from({ length: 32 }, (_, i) => m[i] ?? null);
  return {
    h, pixels,
    bytes: gzipSync(pixels, { level: 9 }),
    meta: { id, w: WIDTH, h, frames: rects, sockets: names, clips: outClips, materials: mats(materials), alt: mats(alt) },
  };
}
