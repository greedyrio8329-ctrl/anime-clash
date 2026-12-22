/** Health bar geometry for fighters, in stage units. Pure layout, no Phaser, so it can be tested in Node. */
export const BAR_W = 26;
export const BAR_H = 3;
/** Vertical step between stacked bars. */
export const BAR_STEP = 7;

/**
 * Which stacking level each fighter's health bar uses. Fighters are taken left to right; a bar moves up a
 * level when a bar already placed on its level would overlap it sideways. Deterministic, at most three levels.
 */
export function barLevels(fighters: readonly { x: number; index: number }[]): Map<number, number> {
  const out = new Map<number, number>();
  const placed: { x: number; lvl: number }[] = [];
  for (const f of [...fighters].sort((a, b) => a.x - b.x)) {
    let lvl = 0;
    while (lvl < 3 && placed.some((p) => p.lvl === lvl && Math.abs(p.x - f.x) < BAR_W + 4)) lvl++;
    placed.push({ x: f.x, lvl });
    out.set(f.index, lvl);
  }
  return out;
}
