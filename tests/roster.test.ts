import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { roster } from '../src/characters/index.ts';
import { LICENCES } from '../src/characters/licences.ts';
import { BLOCKED_SHORT, ROSTER_PLAN, lockedSlots } from '../src/characters/plan.ts';

const root = join(import.meta.dirname, '..');

describe('planned roster', () => {
  it('has fourteen distinct planned entries with the specified names and franchises', () => {
    expect(ROSTER_PLAN.length).toBe(14);
    expect(new Set(ROSTER_PLAN.map((p) => p.id)).size).toBe(14);
    const names = ROSTER_PLAN.map((p) => p.name);
    for (const n of [
      'Goku', 'Vegeta', 'Monkey D. Garp', 'Edward Newgate (Whitebeard)', 'Naruto Uzumaki', 'Sasuke Uchiha',
      'Gojo Satoru', 'Ryomen Sukuna', 'Gon Freecss', 'Isaac Netero', 'Tenka Tamaya', 'Sumi Hayasaka',
    ]) {
      expect(names).toContain(n);
    }
  });

  it('has two fighters per batch, batches 1 to 5, and the two originals outside the batches', () => {
    for (const b of [1, 2, 3, 4, 5] as const) {
      expect(ROSTER_PLAN.filter((p) => p.batch === b).length).toBe(2);
    }
    const originals = ROSTER_PLAN.filter((p) => p.rights === 'original');
    expect(originals.map((p) => p.id).sort()).toEqual(['ondine', 'oren', 'sumi', 'tenka']);
    expect(originals.every((p) => p.batch === 0)).toBe(true);
  });

  it('marks every franchise character as unlicensed until a licence record exists', () => {
    for (const p of ROSTER_PLAN) {
      if (p.franchise === 'Original') continue;
      expect(p.rights).toBe('unlicensed');
    }
  });
});

describe('playable roster against the plan', () => {
  it('every playable fighter is in the plan with matching rights', () => {
    for (const def of roster) {
      const plan = ROSTER_PLAN.find((p) => p.id === def.id);
      expect(plan, `${def.id} is not in ROSTER_PLAN`).toBeDefined();
      expect(def.source.original).toBe(plan!.rights === 'original');
    }
  });

  it('a non-original fighter can only be playable with a licence record and an existing document', () => {
    for (const def of roster) {
      if (def.source.original) continue;
      const rec = LICENCES.find((l) => l.id === def.id);
      expect(rec, `${def.id} is playable without a licence record`).toBeDefined();
      expect(existsSync(join(root, rec!.document)), `${rec!.document} is missing`).toBe(true);
    }
  });

  it('every licence record names a planned fighter and points at a document under docs/licences', () => {
    for (const rec of LICENCES) {
      expect(ROSTER_PLAN.some((p) => p.id === rec.id)).toBe(true);
      expect(rec.document.startsWith('docs/licences/')).toBe(true);
    }
  });

  it('locked slots are exactly the planned fighters that are not playable', () => {
    const playable = new Set(roster.map((d) => d.id));
    const locked = lockedSlots(playable);
    expect(locked.length + playable.size).toBe(14);
    for (const l of locked) expect(playable.has(l.id)).toBe(false);
    expect(locked.map((l) => l.id)).toEqual(expect.arrayContaining(['goku', 'vegeta', 'gon', 'netero']));
  });

  it('the locked label is short enough for a card', () => {
    expect(BLOCKED_SHORT.length).toBeLessThanOrEqual(16);
  });
});
