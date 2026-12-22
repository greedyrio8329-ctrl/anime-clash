import { describe, expect, it } from 'vitest';
import { BAR_W, barLevels } from '../src/render/bars.ts';

describe('health bar stacking', () => {
  it('keeps bars that are well apart on the base level', () => {
    const lv = barLevels([{ x: -200, index: 0 }, { x: 0, index: 1 }, { x: 200, index: 2 }]);
    expect([...lv.values()]).toEqual([0, 0, 0]);
  });

  it('raises a bar that would overlap a neighbour sideways', () => {
    const lv = barLevels([{ x: 0, index: 0 }, { x: BAR_W / 2, index: 1 }]);
    expect(lv.get(0)).toBe(0);
    expect(lv.get(1)).toBe(1);
  });

  it('is deterministic and caps at three levels', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ x: i * 2, index: i }));
    const a = barLevels(many);
    const b = barLevels(many);
    expect([...a.entries()]).toEqual([...b.entries()]);
    for (const v of a.values()) expect(v).toBeLessThanOrEqual(3);
  });
});
