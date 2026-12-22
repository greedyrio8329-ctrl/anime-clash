/**
 * Palette model shared by the sprite baker (previews) and the runtime sprite shader.
 *
 * A sprite pixel stores `material << 3 | shadeSlot`. The palette texture is 256 columns (that index)
 * by LIGHT_LEVELS rows (how much light the pixel receives), so lighting a sprite is one lookup and
 * always lands on a hand-picked ramp colour. Recolours, team tints and imported art are only new
 * palettes; the shader never changes.
 */
export const LIGHT_LEVELS = 8;
export const PALETTE_WIDTH = 256;

export interface Material {
  /** Dark to light, 5 hex colours. */
  ramp: readonly [string, string, string, string, string];
  /** Contour colour. Defaults to a darkened first ramp step. */
  line?: string;
  /** 0..1: how much the material glows on its own (feeds bloom). */
  glow?: number;
}

/** Ramp step chosen by [slot][light level]; slot 0 is the contour line and handled separately. */
const STEPS: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 1, 1, 1],
  [0, 0, 1, 1, 1, 1, 2, 2],
  [0, 1, 1, 2, 2, 2, 3, 3],
  [1, 1, 2, 2, 3, 3, 3, 4],
  [2, 3, 3, 4, 4, 4, 4, 4],
  [3, 3, 3, 4, 4, 4, 4, 4],
  [2, 2, 2, 2, 2, 2, 2, 2],
];

export function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Build an RGBA palette texture. Alpha carries glow strength. */
export function buildPalette(materials: readonly (Material | null)[]): Uint8Array {
  const out = new Uint8Array(PALETTE_WIDTH * LIGHT_LEVELS * 4);
  materials.forEach((m, id) => {
    if (!m || id === 0 || id > 31) return;
    const ramp = m.ramp.map(hexToRgb);
    const base = ramp[0]!;
    const line = m.line ? hexToRgb(m.line) : ([base[0] * 0.42, base[1] * 0.38, base[2] * 0.5] as const);
    const glow = Math.round((m.glow ?? 0) * 255);
    for (let slot = 0; slot < 8; slot++) {
      for (let level = 0; level < LIGHT_LEVELS; level++) {
        const o = (level * PALETTE_WIDTH + ((id << 3) | slot)) * 4;
        const c = slot === 0 ? line : ramp[STEPS[slot]![level]!]!;
        out[o] = c[0]!;
        out[o + 1] = c[1]!;
        out[o + 2] = c[2]!;
        out[o + 3] = slot === 0 ? glow >> 2 : slot === 6 ? Math.max(glow, 160) : glow;
      }
    }
  });
  return out;
}

/** Key light used by both the preview renderer and the shader's default rig (view space). */
export const KEY_LIGHT: readonly [number, number, number] = [-0.46, 0.68, 0.57];

/** Light level (0..LIGHT_LEVELS-1) for a normal under the key light. Mirrors the GLSL. */
export function lightLevel(nx: number, ny: number): number {
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  const l = 0.5 + 0.5 * (nx * KEY_LIGHT[0] + ny * KEY_LIGHT[1] + nz * KEY_LIGHT[2]);
  return Math.max(0, Math.min(LIGHT_LEVELS - 1, Math.floor((l * 1.18 - 0.12) * LIGHT_LEVELS)));
}
