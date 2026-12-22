import { describe, expect, it } from 'vitest';
import { tenka } from '../src/characters/tenka/index.ts';
import { Btn, type CharacterDef, type HitDef, type MoveDef } from '../src/sim/types.ts';
import { makeBattle, step, SURGE_TICKS, type World } from '../src/sim/world.ts';

/** A probe fighter: Tenka's data with one extra move. Used only to test the engine, never shipped. */
function probe(id: string, move: MoveDef, extra: Partial<CharacterDef> = {}): CharacterDef {
  return {
    ...tenka,
    id,
    moves: { ...tenka.moves, PROBE: move },
    commands: [{ btn: 'SPECIAL', dir: 'any', air: false, move: 'PROBE' }, ...tenka.commands],
    ...extra,
  };
}

const pullHit = (pull?: HitDef['pull'], strength: HitDef['strength'] = 'light', stun = 40): HitDef => ({
  dmg: 10, strength, stun, block: 10, stop: 0, push: 2, guard: 5, meter: 10, fx: 'spark', pull,
});

const pullMove = (hit: HitDef, kind: MoveDef['kind'] = 'special'): MoveDef => ({
  id: 'PROBE', name: 'Probe', kind, clip: 'L1', total: 40,
  hits: [{ from: 4, to: 8, box: { x: 0, y: 0, w: 260, h: 120, d: 80 }, hit, strike: 'hand' }],
});

/** A fight with two fighters on the same lane. The attacker is side 0. */
function duel(att: CharacterDef, vic: CharacterDef, victims = 1): World {
  const teams: CharacterDef[][] = [[att], Array.from({ length: victims }, () => vic)];
  const w = makeBattle(teams, 7);
  w.f[0]!.x = 0; w.f[0]!.z = 0;
  w.f.slice(1).forEach((f, i) => {
    f.x = 120 * (i % 2 === 0 ? 1 : -1) * (1 + Math.floor(i / 2) * 0.5);
    f.z = 0;
  });
  return w;
}

const run = (w: World, ticks: number, input: (t: number) => number[] = () => []): void => {
  for (let t = 0; t < ticks; t++) step(w, input(t));
};

describe('pull hits', () => {
  it('draws a grounded victim toward the attacker and stops it at the stop distance', () => {
    const att = probe('pa', pullMove(pullHit({ speed: 12, stop: 40 })));
    const w = duel(att, att);
    const v = w.f[1]!;
    const attacker = w.f[0]!;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    run(w, 30);
    expect(v.state).toBe('hit');
    expect(Math.abs(v.x - attacker.x)).toBeCloseTo(40, 5);
    expect(v.x).toBeGreaterThan(0);
  });

  it('pulls every victim in the box, each once, and keeps them apart', () => {
    const att = probe('pm', pullMove(pullHit({ speed: 12, stop: 40 })));
    const w = duel(att, att, 2);
    const attacker = w.f[0]!;
    // Both victims sit inside the forward hitbox (0..260), one near and one far.
    w.f[1]!.x = 110;
    w.f[2]!.x = 170;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    run(w, 30);
    const [v1, v2] = [w.f[1]!, w.f[2]!];
    // Two victims in one column: both stop at the stop distance, on opposite depth lanes 32 apart (no overlap).
    expect(v1.x - attacker.x).toBeCloseTo(40, 5);
    expect(v2.x - attacker.x).toBeCloseTo(40, 5);
    expect(Math.abs(v2.z - v1.z)).toBeCloseTo(32, 5);
  });

  it('does not pull an airborne victim', () => {
    const att = probe('pz', pullMove(pullHit({ speed: 12, stop: 40 })));
    const w = duel(att, att);
    const v = w.f[1]!;
    v.state = 'air';
    v.y = 60;
    v.vy = 0;
    const attacker = w.f[0]!;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    run(w, 10);
    expect(v.pullStop).toBe(0);
  });

  it('a pull without the pull field knocks back as before', () => {
    const att = probe('pk', pullMove(pullHit(undefined)));
    const w = duel(att, att);
    const attacker = w.f[0]!;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    run(w, 6);
    expect(w.f[1]!.pullStop).toBe(0);
    expect(w.f[1]!.x).toBeGreaterThan(0);
  });
});

describe('charge gauge', () => {
  const gauged = (payoff?: 'surge' | 'grain'): CharacterDef =>
    probe('g', pullMove(pullHit(undefined)), {
      mechanic: { name: 'G', text: 'test', max: 300, gauge: { onHit: 20, onBlock: 5, onHurt: 15, max: 100 }, payoff },
    });

  it('a landed hit fills the attacker and the victim by their own rules', () => {
    const att = gauged();
    const w = duel(att, att);
    const attacker = w.f[0]!;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    run(w, 8);
    expect(attacker.gauge).toBe(20);
    expect(w.f[1]!.gauge).toBe(15);
  });

  it('never exceeds the gauge maximum', () => {
    const att = gauged();
    const w = duel(att, att);
    const attacker = w.f[0]!;
    attacker.gauge = 95;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    run(w, 8);
    expect(attacker.gauge).toBe(100);
  });

  it('a blocked hit fills the blocker, not the attacker, by the block rule', () => {
    const att = gauged();
    const w = duel(att, att);
    const attacker = w.f[0]!;
    const blocker = w.f[1]!;
    blocker.facing = -1;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    // Hold back (right, for a left-facing fighter) so the hit is blocked.
    run(w, 8, () => [0, Btn.RIGHT]);
    expect(blocker.gauge).toBe(5);
    expect(attacker.gauge).toBe(0);
  });

  it('a fighter without a gauge rule keeps the gauge at zero', () => {
    const w = duel(tenka, tenka);
    expect(w.f[0]!.gauge).toBe(0);
    expect(w.f[1]!.gauge).toBe(0);
  });
});

describe('payoffs', () => {
  it('a grain payoff: a heavy from a full gauge stretches the stun and spends the gauge', () => {
    const heavy = pullMove(pullHit(undefined, 'heavy', 40), 'heavy');
    const att = probe('gr', heavy, { mechanic: { name: 'GRAIN', text: 't', max: 100, gauge: { onHit: 0, onBlock: 0, onHurt: 0, max: 100 }, payoff: 'grain' } });
    const w = duel(att, att);
    const attacker = w.f[0]!;
    attacker.gauge = 100;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    run(w, 8);
    expect(attacker.gauge).toBe(0);
    // Stun 40 at reaction 0.9 (Tenka's), stretched by 1.5 for the payoff.
    expect(w.f[1]!.timer).toBeGreaterThanOrEqual(Math.round(40 * tenka.reaction.stun * 1.5) - 8);
  });

  it('a grain payoff does not fire from a light move or below full gauge', () => {
    const light = pullMove(pullHit(undefined, 'light', 40), 'light');
    const att = probe('gl', light, { mechanic: { name: 'GRAIN', text: 't', max: 100, gauge: { onHit: 0, onBlock: 0, onHurt: 0, max: 100 }, payoff: 'grain' } });
    const w = duel(att, att);
    const attacker = w.f[0]!;
    attacker.gauge = 100;
    attacker.state = 'attack';
    attacker.move = att.moves.PROBE!;
    attacker.mt = 0;
    run(w, 8);
    expect(attacker.gauge).toBe(100);
  });

  it('a surge: a special from a full gauge starts surge, spends the gauge and adds damage and pull', () => {
    const special = pullMove(pullHit({ speed: 6, stop: 40 }));
    const att = probe('su', special, { mechanic: { name: 'TIDE', text: 't', max: 100, gauge: { onHit: 0, onBlock: 0, onHurt: 0, max: 100 }, payoff: 'surge' } });
    const w = duel(att, att);
    const attacker = w.f[0]!;
    attacker.gauge = 100;
    run(w, 1, (t) => (t === 0 ? [Btn.SPECIAL] : []));
    expect(attacker.surgeT).toBeGreaterThan(0);
    expect(attacker.gauge).toBe(0);
    expect(attacker.surgeT).toBeLessThanOrEqual(SURGE_TICKS);
  });

  it('surge ends on its own after its duration', () => {
    const att = probe('se', pullMove(pullHit(undefined)));
    const w = duel(att, att);
    w.f[0]!.surgeT = 10;
    run(w, 12);
    expect(w.f[0]!.surgeT).toBe(0);
  });

  it('surge adds 20 percent damage to landed hits', () => {
    const att = probe('sd', pullMove(pullHit(undefined)));
    const base = duel(att, att);
    base.f[0]!.state = 'attack';
    base.f[0]!.move = att.moves.PROBE!;
    base.f[0]!.mt = 0;
    run(base, 8);
    const boosted = duel(att, att);
    boosted.f[0]!.surgeT = SURGE_TICKS;
    boosted.f[0]!.state = 'attack';
    boosted.f[0]!.move = att.moves.PROBE!;
    boosted.f[0]!.mt = 0;
    run(boosted, 8);
    const lost = (w: World): number => w.f[1]!.def.stats.hp - w.f[1]!.hp;
    expect(lost(boosted)).toBe(Math.round(10 * 1.2));
    expect(lost(base)).toBe(10);
  });
});
