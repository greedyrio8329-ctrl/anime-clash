import type { LoadedAtlas } from '../anim/atlas.ts';
import { buildPalette, lightLevel, PALETTE_WIDTH } from '../shared/palette.ts';

/** Light level for each packed normal byte (two nibbles, x then y). Same maths as the runtime shader. */
const LEVEL = new Uint8Array(256);
for (let nb = 0; nb < 256; nb++) {
  const nx = (Math.floor(nb / 16) - 7.5) / 7.5;
  const ny = ((nb % 16) - 7.5) / 7.5;
  LEVEL[nb] = lightLevel(nx, ny);
}

/**
 * Resolves a baked atlas to RGBA pixels. The key light is fixed, so each pixel's light level is known at load
 * time and the palette lookup is done once here. `fam` swaps material 1 for an effect colour family.
 */
export function atlasRgba(atlas: LoadedAtlas, fam = 0): Uint8ClampedArray<ArrayBuffer> {
  const pal = buildPalette(atlas.meta.materials);
  const { idx, nrm } = atlas;
  const out = new Uint8ClampedArray(new ArrayBuffer(idx.length * 4));
  for (let i = 0; i < idx.length; i++) {
    const v0 = idx[i]!;
    if (!v0) continue;
    const v = fam && v0 >> 3 === 1 ? (fam << 3) | (v0 & 7) : v0;
    const p = (LEVEL[nrm[i]!]! * PALETTE_WIDTH + v) * 4;
    const o = i * 4;
    out[o] = pal[p]!;
    out[o + 1] = pal[p + 1]!;
    out[o + 2] = pal[p + 2]!;
    out[o + 3] = 255;
  }
  return out;
}
