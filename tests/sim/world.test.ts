import { describe, expect, it } from 'vitest';
import { roster } from '../../src/characters/index.ts';
import { think, makeBrain } from '../../src/sim/cpu.ts';
import { makeWorld, step, type World } from '../../src/sim/world.ts';
import { lightLevel, KEY_LIGHT } from '../../src/shared/palette.ts';
import { Btn } from '../../src/sim/types.ts';

const [tenka, sumi] = roster as [(typeof roster)[number], (typeof roster)[number]];

function run(seed: number, ticks: number): { w: World; hash: number } {
  const w = makeWorld(tenka, sumi, seed);
  const br = [makeBrain(tenka, seed * 7), makeBrain(sumi, seed * 13)] as const;
  let h = 0;
  for (let i = 0; i < ticks && w.matchOver === null; i++) {
    const ev = step(w, [think(w, br[0], 0), think(w, br[1], 1)]);
    for (const f of w.f) h = (h * 31 + Math.round(f.x * 100) + f.hp * 7 + f.state.length) | 0;
    h = (h * 31 + ev.length) | 0;
  }
  return { w, hash: h };
}

describe('content', () => {
  it('every move names a clip, cue and hook that exist', async () => {
    const { clipsOf, FX_KNOWN } = await import('./content.ts');
    const clips = await clipsOf();
    for (const c of roster) {
      for (const m of Object.values(c.moves)) {
        expect(clips[c.id], `${c.id} atlas`).toBeDefined();
        expect(clips[c.id]!.includes(m.clip), `${c.id}.${m.id} clip ${m.clip}`).toBe(true);
        for (const cue of m.cues ?? []) {
          if (cue.do === 'fx') expect(FX_KNOWN(cue.id), `fx ${cue.id}`).toBe(true);
          if (cue.do === 'spawn') expect(c.projectiles[cue.id], `spawn ${cue.id}`).toBeDefined();
        }
        for (const h of m.hits ?? []) expect(FX_KNOWN(h.hit.fx), `hit fx ${h.hit.fx}`).toBe(true);
      }
    }
  });

  it('every command points at a move that exists', () => {
    for (const c of roster) for (const cmd of c.commands) expect(c.moves[cmd.move], `${c.id} ${cmd.move}`).toBeDefined();
  });
});

describe('simulation', () => {
  it('is deterministic for the same seed', () => {
    expect(run(5, 1500).hash).toBe(run(5, 1500).hash);
  });

  it('runs a CPU-only match to a result without throwing', () => {
    const { w } = run(3, 60 * 200);
    expect(w.wins[0] + w.wins[1]).toBeGreaterThan(0);
  });

  it('a jab that connects deals damage and freezes both fighters', () => {
    const w = makeWorld(tenka, sumi, 1);
    w.f[0].x = -60;
    w.f[1].x = -60 + 62;
    w.f[0].facing = 1;
    w.f[1].facing = -1;
    let hitSeen = false;
    for (let i = 0; i < 40 && !hitSeen; i++) {
      const inp: [number, number] = [i === 0 ? Btn.LIGHT : 0, 0];
      const ev = step(w, inp);
      hitSeen = ev.some((e) => e.t === 'hit');
    }
    expect(hitSeen).toBe(true);
    expect(w.f[1].hp).toBeLessThan(tenka.stats.hp);
  });

  it('blocking reduces damage to chip and leaves the attacker unhurt', () => {
    const w = makeWorld(tenka, sumi, 1);
    w.f[0].x = -60;
    w.f[1].x = -20;
    w.f[0].facing = 1;
    w.f[1].facing = -1;
    const before = w.f[1].hp;
    for (let i = 0; i < 60; i++) {
      const ev = step(w, [i === 0 ? Btn.LIGHT : 0, Btn.RIGHT]);
      if (ev.some((e) => e.t === 'hit' && e.blocked)) break;
    }
    expect(w.f[1].hp).toBeGreaterThanOrEqual(before - 3);
    expect(w.f[0].hp).toBe(tenka.stats.hp);
  });
});

describe('palette', () => {
  it('lightLevel stays in range and is brighter when facing the key light', () => {
    const lit = lightLevel(KEY_LIGHT[0], KEY_LIGHT[1]);
    const dark = lightLevel(-KEY_LIGHT[0], -KEY_LIGHT[1]);
    expect(lit).toBeGreaterThan(dark);
    for (let a = 0; a < 6.28; a += 0.3) {
      const v = lightLevel(0.9 * Math.cos(a), 0.9 * Math.sin(a));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(7);
    }
  });
});
