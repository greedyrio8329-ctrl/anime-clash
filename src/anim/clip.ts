import type { AtlasMeta, ClipMeta } from '../shared/atlas.ts';

/** Looks up what to draw for a clip at a given tick. Pure: the same inputs always give the same drawing. */
export interface FrameRef {
  /** Pixel rect in the atlas and offset from the feet (y down). */
  rect: readonly [x: number, y: number, w: number, h: number];
  ox: number;
  oy: number;
  /** Index into the clip's frames. */
  index: number;
  /** Drawing index into AtlasMeta.frames (the Phaser frame name). */
  drawing: number;
}

export function clipOf(meta: AtlasMeta, id: string): ClipMeta {
  const c = meta.clips[id];
  if (!c) throw new Error(`Atlas "${meta.id}" has no clip "${id}"`);
  return c;
}

export function frameAt(meta: AtlasMeta, id: string, ct: number): FrameRef {
  const c = clipOf(meta, id);
  const t = c.loop ? ((ct % c.len) + c.len) % c.len : Math.min(ct, c.len - 1);
  let lo = 0, hi = c.t.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (c.t[mid]! <= t) lo = mid;
    else hi = mid - 1;
  }
  const drawing = meta.frames[c.f[lo]!]!;
  return { rect: [drawing[0]!, drawing[1]!, drawing[2]!, drawing[3]!], ox: drawing[4]!, oy: drawing[5]!, index: lo, drawing: c.f[lo]! };
}

/** Attachment point `name` for the current drawing, or null when the clip does not carry it. */
export function socketAt(meta: AtlasMeta, id: string, index: number, name: string): [number, number, number] | null {
  const k = meta.sockets.indexOf(name);
  if (k < 0) return null;
  const c = clipOf(meta, id);
  const base = index * meta.sockets.length * 3 + k * 3;
  const s = c.s;
  if (base + 2 >= s.length) return null;
  return [s[base]!, s[base + 1]!, s[base + 2]!];
}
