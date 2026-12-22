import { LIGHT_LEVELS, PALETTE_WIDTH, buildPalette, lightLevel, type Material } from '../../../src/shared/palette.ts';
import { encodePng } from './png.ts';
import type { PixelFrame } from './raster.ts';

/** RGBA canvas used by review sheets. */
export class Canvas {
  readonly px: Uint8Array;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number, bg: readonly [number, number, number] = [44, 46, 74]) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) this.px.set([bg[0], bg[1], bg[2], 255], i * 4);
  }
  set(x: number, y: number, r: number, g: number, b: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px.set([r, g, b, 255], (y * this.w + x) * 4);
  }
  png(zoom = 1): Buffer {
    if (zoom === 1) return encodePng(this.w, this.h, 4, this.px);
    const W = this.w * zoom, H = this.h * zoom;
    const o = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (Math.floor(y / zoom) * this.w + Math.floor(x / zoom)) * 4;
        o.set(this.px.subarray(i, i + 4), (y * W + x) * 4);
      }
    }
    return encodePng(W, H, 4, o);
  }
}

/** Draw a baked frame the way the game's sprite shader lights it by default. */
export function blit(c: Canvas, f: PixelFrame, pal: Uint8Array, dx: number, dy: number, crop?: readonly [number, number, number, number]): void {
  const [cx, cy, cw, chh] = crop ?? [0, 0, f.w, f.h];
  for (let y = 0; y < chh; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y + cy) * f.w + x + cx;
      const v = f.idx[i];
      if (!v) continue;
      const lv = Math.min(LIGHT_LEVELS - 1, lightLevel(f.nx[i]! / 127, f.ny[i]! / 127));
      const o = (lv * PALETTE_WIDTH + v) * 4;
      c.set(dx + x, dy + y, pal[o]!, pal[o + 1]!, pal[o + 2]!);
    }
  }
}

export const paletteFor = (m: readonly (Material | null)[], alt?: readonly (Material | null)[]): Uint8Array => {
  const merged = m.slice();
  alt?.forEach((v, i) => {
    if (v) merged[i] = v;
  });
  return buildPalette(merged);
};
