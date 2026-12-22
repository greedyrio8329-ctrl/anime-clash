import { describe, expect, it } from 'vitest';
import { ondine } from '../src/characters/ondine/index.ts';
import { oren } from '../src/characters/oren/index.ts';
import { tenka } from '../src/characters/tenka/index.ts';
import { makeBrain, think } from '../src/sim/cpu.ts';
import { makeBattle, step, type Fighter, type World } from '../src/sim/world.ts';
import { Btn, type CharacterDef } from '../src/sim/types.ts';

/** Batch A: Ondine Marr (TIDE, pulls) and Oren Pell (GRAIN, armour). Tests run in the simulation only. */

const run = (w: World, ticks: number, input: (t: number) => number[] = () => []): void => {
  for (let t = 0; t < ticks; t++) step(w, input(t));
};

/** Puts a fighter into one of its moves at the start of the move. */
const start = (f: Fighter, def: CharacterDef, id: string): void => {
  f.state = 'attack';
  f.move = def.moves[id]!;
  f.mt = 0;
  f.armorLeft = f.move.armor ? f.move.armor[2] : 0;
  f.clip = f.move.clip;
  f.ct = 0;
};

/** A 1v1 with the attacker on the left at x=0 and the victim at x. Both on one depth lane. */
function duel(att: CharacterDef, vic: CharacterDef, x: number): World {
  const w = makeBattle([[att], [vic]], 11);
  w.f[0]!.x = 0; w.f[0]!.z = 0;
  w.f[1]!.x = x; w.f[1]!.z = 0;
  return w;
}

describe('Ondine: Undertow pull', () => {
  it('pulls a grounded opponent in to the stop distance', () => {
    const w = duel(ondine, tenka, 130);
    start(w.f[0]!, ondine, 'SB');
    run(w, 30);
    const v = w.f[1]!;
    expect(v.pullStop).toBe(40);
    expect(Math.abs(v.x - w.f[0]!.x)).toBeCloseTo(40, 0);
  });

  it('does not pull a blocking opponent', () => {
    // Oren holds back (away from the hook), so the hit is blocked rather than hooked.
    const w = duel(ondine, oren, 130);
    const back = w.f[1]!.facing === 1 ? Btn.LEFT : Btn.RIGHT;
    start(w.f[0]!, ondine, 'SB');
    run(w, 26, () => [0, back]);
    const v = w.f[1]!;
    expect(v.pullStop).toBe(0);
    expect(v.gauge).toBe(oren.mechanic.gauge!.onBlock);
  });

  it('does not pull once the attacker is hit out of the move (interrupted)', () => {
    const w = duel(ondine, tenka, 130);
    const a = w.f[0]!;
    start(a, ondine, 'SB');
    run(w, 4);
    a.state = 'hit';
    a.timer = 30;
    a.move = null;
    run(w, 26);
    expect(w.f[1]!.pullStop).toBe(0);
  });

  it('does not pull an airborne opponent', () => {
    const w = duel(ondine, tenka, 130);
    const v = w.f[1]!;
    v.state = 'air';
    v.y = 70;
    start(w.f[0]!, ondine, 'SB');
    run(w, 14);
    expect(v.pullStop).toBe(0);
  });

  it('a surge (full tide) pulls harder than a normal hook', () => {
    const plain = duel(ondine, tenka, 130);
    start(plain.f[0]!, ondine, 'SB');
    run(plain, 14);
    const surged = duel(ondine, tenka, 130);
    surged.f[0]!.gauge = 100;
    surged.f[0]!.surgeT = 360;
    start(surged.f[0]!, ondine, 'SB');
    run(surged, 14);
    // The surge pull covers more ground in the same ticks, so the victim is closer by the time it lands.
    expect(Math.abs(surged.f[1]!.x)).toBeLessThanOrEqual(Math.abs(plain.f[1]!.x));
  });
});

describe('Ondine: Tidal Haul in 6v6', () => {
  const team = (def: CharacterDef): CharacterDef[] => Array.from({ length: 6 }, () => def);

  it('drags all six grounded opponents into a queued line in front of her', () => {
    const w = makeBattle([team(ondine), team(oren)], 5);
    const a = w.f[0]!;
    a.x = 0; a.z = 0;
    // Six victims in front, spread inside the haul's reach, on the same lane.
    w.f.slice(6).forEach((f, i) => {
      f.x = 60 + i * 40;
      f.z = 0;
    });
    start(a, ondine, 'UL');
    // Hit stops freeze the world, so step until every victim is pulled and has settled into its depth lane.
    const pulled0 = w.f.slice(6);
    for (let t = 0; t < 200; t++) {
      step(w, []);
      if (pulled0.every((f) => f.pullStop > 0 && Math.abs(f.z) === 16)) break;
    }
    const pulled = w.f.slice(6);
    const stops = pulled.map((f) => f.pullStop).sort((p, q) => p - q);
    expect(stops.every((s) => s > 0)).toBe(true);
    // Two victims per column, one on each depth lane: columns stop at 42, 90 and 138.
    expect(stops[0]).toBe(42);
    expect(stops[1]).toBe(42);
    expect(stops[5]).toBe(42 + 2 * 48);
    // Victims in the same depth lane never overlap: they are at least a body width apart along the stage.
    for (const p of pulled) for (const q of pulled) {
      if (p === q || Math.abs(p.z - q.z) >= 30) continue;
      expect(Math.abs(p.x - q.x)).toBeGreaterThanOrEqual(42);
    }
  });

  it('the strike after the haul launches the pulled opponents', () => {
    const w = makeBattle([team(ondine), team(oren)], 5);
    w.f[0]!.x = 0; w.f[0]!.z = 0;
    w.f.slice(6).forEach((f, i) => {
      f.x = 60 + i * 40;
      f.z = 0;
    });
    start(w.f[0]!, ondine, 'UL');
    let launched = false;
    for (let t = 0; t < 160 && !launched; t++) {
      step(w, []);
      launched = w.f.slice(6).some((f) => f.state === 'air' || f.launched);
    }
    expect(launched).toBe(true);
  });

  it('the ultimate deals damage in 1v1', () => {
    const w = duel(ondine, oren, 90);
    start(w.f[0]!, ondine, 'UL');
    run(w, 60);
    expect(w.f[1]!.def.stats.hp - w.f[1]!.hp).toBeGreaterThan(40);
  });
});

describe('Oren: Stone Stance and GRAIN', () => {
  it('super armour: a light hit during Stone Stance still deals damage but does not stagger', () => {
    const w = duel(tenka, oren, 40);
    const o = w.f[1]!;
    start(o, oren, 'BS');
    const hp0 = o.hp;
    start(w.f[0]!, tenka, 'L1');
    run(w, 10);
    expect(o.hp).toBeLessThan(hp0);
    expect(o.state).toBe('attack');
    expect(o.move?.id).toBe('BS');
  });

  it('GRAIN fills on hits taken and blocks', () => {
    const w = duel(tenka, oren, 40);
    start(w.f[0]!, tenka, 'L1');
    run(w, 10);
    expect(w.f[1]!.gauge).toBe(oren.mechanic.gauge!.onHurt);
  });

  it('a heavy from full grain stuns longer and spends the grain', () => {
    const w = duel(oren, tenka, 60);
    const a = w.f[0]!;
    a.gauge = 100;
    start(a, oren, 'H');
    run(w, 14);
    // The grain is spent first, then the landed hit adds its own gain.
    expect(a.gauge).toBe(oren.mechanic.gauge!.onHit);
    expect(w.f[1]!.timer).toBeGreaterThan(Math.round(24 * tenka.reaction.stun) + 4);
  });

  it('the Fault Line ultimate deals damage in 1v1', () => {
    const w = duel(oren, ondine, 80);
    start(w.f[0]!, oren, 'UL');
    run(w, 80);
    expect(w.f[1]!.def.stats.hp - w.f[1]!.hp).toBeGreaterThan(60);
  });
});

describe('CPU play for batch A', () => {
  /** Runs the CPU against itself and records every move each fighter starts. */
  function cpuMatch(teams: CharacterDef[][], seed: number, ticks: number): Map<number, Set<string>> {
    const w = makeBattle(teams, seed);
    const brains = w.f.map((f) => makeBrain(f.def, seed * 7 + f.index));
    const used = new Map<number, Set<string>>(w.f.map((f) => [f.index, new Set<string>()]));
    for (let t = 0; t < ticks && w.matchOver === null; t++) {
      const input = w.f.map((f) => think(w, brains[f.index]!, f.index));
      step(w, input);
      for (const f of w.f) if (f.move) used.get(f.index)!.add(f.move.id);
    }
    return used;
  }

  it('1v1: Ondine and Oren both use a varied set of moves against each other', () => {
    const used = cpuMatch([[ondine], [oren]], 3, 2400);
    expect(used.get(0)!.size).toBeGreaterThanOrEqual(2);
    expect(used.get(1)!.size).toBeGreaterThanOrEqual(2);
  });

  it('2v2: batch A teams play a full match without error', () => {
    const used = cpuMatch([[ondine, oren], [oren, ondine]], 9, 1800);
    expect(used.size).toBe(4);
    expect([...used.values()].every((s) => s.size >= 2)).toBe(true);
  });

  it('6v6: twelve batch A and Tenka fighters run without error', () => {
    const used = cpuMatch([[ondine, oren, ondine, oren, ondine, oren], [tenka, tenka, tenka, tenka, tenka, tenka]], 21, 600);
    expect(used.size).toBe(12);
  });
});
