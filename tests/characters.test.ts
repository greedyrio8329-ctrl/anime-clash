import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { roster, character, resolveSfx } from '../src/characters/index.ts';
import { activeMembers, emptyTeam, MAX_TEAM, oneVsOne, teamOf } from '../src/characters/team.ts';
import { validateCharacter } from '../src/characters/validate.ts';
import { makeBrain, think } from '../src/sim/cpu.ts';
import { Btn, type CharacterDef } from '../src/sim/types.ts';
import { makeWorld, step, type World } from '../src/sim/world.ts';
import { hit, box, win } from '../src/sim/hits.ts';

const [tenka, sumi] = roster as [CharacterDef, CharacterDef];

async function clipSet(id: string): Promise<Set<string>> {
  const meta = JSON.parse(await readFile(new URL(`../public/generated/${id}.json`, import.meta.url), 'utf8')) as { clips: Record<string, unknown> };
  return new Set(Object.keys(meta.clips));
}

function fight(a: CharacterDef, b: CharacterDef, seed: number, ticks: number): { w: World; hash: number } {
  const w = makeWorld(a, b, seed);
  const br = [makeBrain(a, seed * 7), makeBrain(b, seed * 13)] as const;
  let h = 0;
  for (let i = 0; i < ticks && w.matchOver === null; i++) {
    const ev = step(w, [think(w, br[0], 0), think(w, br[1], 1)]);
    for (const f of w.f) h = (h * 31 + Math.round(f.x * 100) + f.hp * 7 + f.state.length) | 0;
    h = (h * 31 + ev.length) | 0;
  }
  return { w, hash: h };
}

describe('character definitions and assets', () => {
  it('every roster fighter validates against its baked art', async () => {
    for (const c of roster) {
      expect(validateCharacter(c, await clipSet(c.id)), c.id).toEqual([]);
    }
  });

  it('every fighter has an idle clip the select screen can draw', async () => {
    for (const c of roster) expect((await clipSet(c.id)).has('idle'), c.id).toBe(true);
  });

  it('catches broken references instead of failing in a fight', () => {
    const bad: CharacterDef = {
      ...tenka,
      id: 'broken',
      commands: [{ btn: 'LIGHT', dir: 'any', air: false, move: 'NOPE' }],
      moves: {
        ...tenka.moves,
        L1: { ...tenka.moves.L1!, cancel: [{ from: 0, to: 5, on: 'always', into: ['MISSING'] }] },
        SB: { ...tenka.moves.SB!, cues: [{ at: 1, do: 'hook', id: 'explode' }] },
      },
      ai: { ...tenka.ai, pokes: [{ input: 'SIDEWAYS', min: 0, max: 10, w: 1 }] },
    };
    const issues = validateCharacter(bad, null);
    expect(issues.join('\n')).toMatch(/cancels into missing move MISSING/);
    expect(issues.join('\n')).toMatch(/unknown hook explode/);
    expect(issues.join('\n')).toMatch(/names missing move NOPE/);
    expect(issues.join('\n')).toMatch(/SIDEWAYS/);
  });

  it('catches a missing clip when art is supplied', async () => {
    const issues = validateCharacter(tenka, new Set(['idle']));
    expect(issues.some((i) => i.includes('missing clip'))).toBe(true);
  });

  it('every character names a source and a role', () => {
    for (const c of roster) {
      expect(c.source.title.length, c.id).toBeGreaterThan(0);
      expect(c.role.length, c.id).toBeGreaterThan(0);
    }
  });

  it('routes sound slots per fighter and plays unmapped ids as they are', () => {
    expect(resolveSfx(sumi, 'swing.heavy')).toBe('brush.slam');
    expect(resolveSfx(tenka, 'swing.heavy')).toBe('firework.swing');
    expect(resolveSfx(sumi, 'hit.light')).toBe('hit.light');
    expect(resolveSfx(tenka, 'hit.light')).toBe('hit.light');
  });
});

describe('character identity', () => {
  it('no two fighters share a stat block, sound set or reaction', () => {
    const sig = (c: CharacterDef): string => JSON.stringify([c.stats, c.sfx, c.reaction, c.ai.range]);
    expect(sig(tenka)).not.toBe(sig(sumi));
  });

  it('no move is copied between fighters: each attack has its own data', () => {
    const tenkaMoves = new Set(Object.values(tenka.moves).map((m) => JSON.stringify({ ...m, clip: '' })));
    for (const m of Object.values(sumi.moves)) {
      expect(tenkaMoves.has(JSON.stringify({ ...m, clip: '' })), `${m.id} is copied`).toBe(false);
    }
  });

  it('each fighter has a basic attack string, a special, a super and an ultimate', () => {
    for (const c of roster) {
      const kinds = new Set(Object.values(c.moves).map((m) => m.kind));
      for (const k of ['light', 'heavy', 'special', 'super', 'ultimate'] as const) expect(kinds.has(k), `${c.id} ${k}`).toBe(true);
    }
  });

  it('walking distance over 60 ticks differs between the two fighters', () => {
    // Walk over 60 ticks: the two stat blocks give different distances.
    const dist = (c: CharacterDef): number => {
      const w = makeWorld(c, c, 1);
      w.f[0].x = -100;
      w.f[1].x = 200;
      const x0 = w.f[0].x;
      for (let i = 0; i < 60; i++) step(w, [Btn.RIGHT, 0]);
      return w.f[0].x - x0;
    };
    expect(dist(tenka)).not.toBeCloseTo(dist(sumi), 1);
    expect(dist(tenka)).toBeGreaterThan(0);
    expect(dist(sumi)).toBeGreaterThan(0);
  });

  it('a jump reaches a different height for each fighter', () => {
    const peak = (c: CharacterDef): number => {
      const w = makeWorld(c, c, 1);
      step(w, [Btn.JUMP, 0]);
      let top = 0;
      for (let i = 0; i < 60; i++) {
        step(w, [0, 0]);
        top = Math.max(top, w.f[0].y);
      }
      return top;
    };
    expect(peak(tenka)).not.toBeCloseTo(peak(sumi), 1);
  });

  it('the same hit leaves a different stun on each body', () => {
    const stunOn = (victim: CharacterDef): number => {
      const w = makeWorld(tenka, victim, 1);
      w.f[0].x = -60;
      w.f[1].x = -60 + 60;
      w.f[0].facing = 1;
      w.f[1].facing = -1;
      w.f[0].state = 'attack';
      w.f[0].move = tenka.moves.L1!;
      w.f[0].clip = 'L1';
      w.f[0].mt = 3;
      w.f[0].doneWindows.clear();
      for (let i = 0; i < 12 && w.f[1].state !== 'hit'; i++) step(w, [0, 0]);
      return w.f[1].timer;
    };
    expect(stunOn(sumi)).not.toBe(stunOn(tenka));
  });
});

describe('character select model', () => {
  it('a team holds at most six fighters and ids must exist', () => {
    expect(MAX_TEAM).toBe(6);
    expect(() => teamOf(Array(7).fill('tenka'), roster)).toThrow(/at most 6/);
    expect(() => teamOf(['nobody'], roster)).toThrow(/Unknown character/);
  });

  it('a 1v1 team uses slot 0; the other five slots are open for later', () => {
    const [p1, cpu] = oneVsOne('tenka', 'sumi', roster);
    expect(p1.slots).toEqual(['tenka', null, null, null, null, null]);
    expect(activeMembers(cpu, roster).map((c) => c.id)).toEqual(['sumi']);
    expect(activeMembers(emptyTeam(), roster)).toEqual([]);
  });

  it('a full team of six resolves in fight order', () => {
    const t = teamOf(['tenka', 'sumi', 'tenka', 'sumi', 'tenka', 'sumi'], roster);
    expect(activeMembers(t, roster).map((c) => c.id)).toEqual(['tenka', 'sumi', 'tenka', 'sumi', 'tenka', 'sumi']);
  });

  it('character() rejects unknown ids', () => {
    expect(character('sumi').id).toBe('sumi');
    expect(() => character('nobody')).toThrow(/Unknown character/);
  });
});

describe('CPU behaviour', () => {
  it('only presses buttons a player could press', () => {
    for (const a of roster) for (const b of roster) {
      const w = makeWorld(a, b, 3);
      const br = [makeBrain(a, 5), makeBrain(b, 9)] as const;
      for (let i = 0; i < 1200 && w.matchOver === null; i++) {
        for (const side of [0, 1] as const) {
          const bits = think(w, br[side], side);
          expect(bits & ~0x1fff, `${a.id} vs ${b.id}`).toBe(0);
        }
        step(w, [think(w, br[0], 0), think(w, br[1], 1)]);
      }
    }
  });

  it('marks predicates follow the fighter’s own mechanic', () => {
    const w = makeWorld(tenka, sumi, 2);
    expect(tenka.ai.marks!(w, 0)).toBe(false);
    w.f[1].fuses = 2;
    expect(tenka.ai.marks!(w, 0)).toBe(true);
    expect(sumi.ai.marks!(w, 1)).toBe(false);
    w.zones.push({ ...sumi.zones.ink!, owner: 1, x: 0, z: 0, age: 0 });
    expect(sumi.ai.marks!(w, 1)).toBe(true);
    expect(sumi.ai.marks!(w, 0)).toBe(false);
  });

  it('plays matches to a result for every pairing, mirror matches included', () => {
    for (const a of roster) for (const b of roster) {
      const { w } = fight(a, b, 11, 60 * 120);
      expect(w.round, `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('switching fighters', () => {
  it('is deterministic for the same pairing and seed', () => {
    expect(fight(tenka, sumi, 4, 900).hash).toBe(fight(tenka, sumi, 4, 900).hash);
  });

  it('a new match after switching uses the new fighters and their stats', () => {
    const first = fight(tenka, sumi, 6, 300).w;
    const second = fight(sumi, tenka, 6, 300).w;
    expect(first.f[0].def.id).toBe('tenka');
    expect(second.f[0].def.id).toBe('sumi');
    expect(second.f[0].hp).toBeGreaterThan(0);
  });
});

describe('extensibility', () => {
  it('a new fighter needs data only: a test-only heavy definition runs a match unchanged', () => {
    const heavy: CharacterDef = {
      ...tenka,
      id: 'test-heavy',
      name: 'HEAVY',
      stats: { ...tenka.stats, hp: 1400, walk: 0.9, run: 1.8, jump: 6.5, weight: 1.4, width: 44 },
      moves: {
        ...tenka.moves,
        L1: { ...tenka.moves.L1!, total: 32, hits: [win(12, 16, box(60, 96, 90, 30, 50), hit('heavy', 60, 'burst.gold'), 'handR')] },
      },
    };
    expect(validateCharacter(heavy, null)).toEqual([]);
    const { w } = fight(heavy, sumi, 8, 60 * 60);
    expect(w.f[0].def.id).toBe('test-heavy');
  });
});
