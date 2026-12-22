import type { Box, HitDef, HitWindow, Strength } from './types.ts';

/** Baseline reactions per strength; moves state only what makes them different. */
const BASE: Record<Strength, Omit<HitDef, 'dmg' | 'fx'>> = {
  light: { strength: 'light', stun: 17, block: 11, stop: 6, push: 3.4, guard: 7, meter: 5, react: 'high' },
  medium: { strength: 'medium', stun: 21, block: 14, stop: 9, push: 5, guard: 12, meter: 7, react: 'low' },
  heavy: { strength: 'heavy', stun: 28, block: 19, stop: 13, push: 7, guard: 20, meter: 11, react: 'heavy' },
  massive: { strength: 'massive', stun: 34, block: 24, stop: 18, push: 9, guard: 34, meter: 0, react: 'heavy' },
};

export const hit = (strength: Strength, dmg: number, fx: string, extra: Partial<HitDef> = {}): HitDef => ({ ...BASE[strength], dmg, fx, ...extra });

export const box = (x: number, y: number, w: number, h: number, d = 34): Box => ({ x, y, w, h, d });

export const win = (from: number, to: number, b: Box, h: HitDef, strike: string): HitWindow => ({ from, to, box: b, hit: h, strike });
