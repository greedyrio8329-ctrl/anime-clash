import { describe, expect, it } from 'vitest';
import { roster } from '../src/characters/index.ts';
import { buildTeam, TEAM_SIZES } from '../src/characters/team.ts';
import { makeBrain, think } from '../src/sim/cpu.ts';
import { advance, controlBits, makeControl, playerOf, switchPlayer, SWITCH_COOLDOWN } from '../src/sim/control.ts';
import { Btn, type CharacterDef } from '../src/sim/types.ts';
import { alive, livingOf, makeBattle, STAGE_HALF, teamHp, targetOf, type Event, type World } from '../src/sim/world.ts';

const [tenka, sumi] = roster as [CharacterDef, CharacterDef];
const pool = [tenka, sumi];

/** Two teams of the given sizes, alternating the roster so both fighters appear. */
function teams(n: number, m: number): CharacterDef[][] {
  const pick = (k: number): CharacterDef[] => Array.from({ length: k }, (_, i) => pool[i % pool.length]!);
  return [pick(n), pick(m)];
}

interface Run {
  w: World;
  hash: number;
  hits: number;
  kos: number;
  ticks: number;
  maxAliveTotal: number;
}

/** Plays a battle with every fighter CPU-controlled (no human bits) until the match ends or `max` ticks pass. */
function playCpu(t: CharacterDef[][], seed: number, max: number): Run {
  const w = makeBattle(t, seed);
  const ctl = makeControl(w, seed + 1);
  let hash = 0;
  let hits = 0, kos = 0, ticks = 0, maxAliveTotal = 0;
  while (ticks < max && w.matchOver === null) {
    const ev: Event[] = advance(w, ctl, 0);
    for (const e of ev) {
      if (e.t === 'hit') hits++;
      if (e.t === 'ko') kos++;
    }
    for (const f of w.f) hash = (hash * 31 + Math.round(f.x * 100) + f.hp * 7 + f.state.length) | 0;
    hash = (hash * 31 + ev.length) | 0;
    maxAliveTotal = Math.max(maxAliveTotal, livingOf(w, 0).length + livingOf(w, 1).length);
    ticks++;
  }
  return { w, hash, hits, kos, ticks, maxAliveTotal };
}

describe('team configuration', () => {
  it('builds every team size from 1 v 1 to 6 v 6, and unequal sides', () => {
    for (const n of TEAM_SIZES) for (const m of TEAM_SIZES) {
      const w = makeBattle(teams(n, m), 1);
      expect(w.f.length, `${n} v ${m}`).toBe(n + m);
      expect(livingOf(w, 0).length, `${n} v ${m} side 0`).toBe(n);
      expect(livingOf(w, 1).length, `${n} v ${m} side 1`).toBe(m);
    }
  });

  it('starts with exactly one player fighter, on side 0', () => {
    const w = makeBattle(teams(3, 4), 1);
    expect(w.f.filter((f) => f.player).map((f) => [f.side, f.slot])).toEqual([[0, 0]]);
  });

  it('rejects empty teams and teams larger than six', () => {
    expect(() => makeBattle([[], [tenka]], 1)).toThrow();
    expect(() => makeBattle([[tenka], Array(7).fill(sumi)], 1)).toThrow();
    expect(() => makeBattle([[tenka]], 1)).toThrow();
  });

  it('keeps every fighter on a separate start position', () => {
    const w = makeBattle(teams(6, 6), 1);
    const spots = new Set(w.f.map((f) => `${f.x}:${f.z}`));
    expect(spots.size).toBe(12);
    for (const f of w.f) expect(Math.abs(f.x)).toBeLessThanOrEqual(STAGE_HALF);
  });

  it('buildTeam fills a side from the roster in order and rejects bad sizes', () => {
    expect(buildTeam('tenka', 1, ['tenka', 'sumi'])).toEqual(['tenka']);
    expect(buildTeam('tenka', 5, ['tenka', 'sumi'])).toEqual(['tenka', 'sumi', 'tenka', 'sumi', 'tenka']);
    expect(buildTeam('sumi', 3, ['tenka', 'sumi'])).toEqual(['sumi', 'tenka', 'sumi']);
    expect(() => buildTeam('tenka', 0, ['tenka'])).toThrow();
    expect(() => buildTeam('tenka', 7, ['tenka'])).toThrow();
    expect(() => buildTeam('nobody', 2, ['tenka'])).toThrow();
  });
});

describe('twelve fighters at once (6 v 6)', () => {
  it('runs twelve active fighters through a full match with sane state every tick', () => {
    const w = makeBattle(teams(6, 6), 42);
    const ctl = makeControl(w, 43);
    expect(w.f.length).toBe(12);
    let hits = 0;
    let sawBothSides = false;
    for (let t = 0; t < 2400 && w.matchOver === null; t++) {
      const ev = advance(w, ctl, 0);
      for (const e of ev) if (e.t === 'hit') hits++;
      for (const f of w.f) {
        expect(Number.isFinite(f.x), `x at tick ${t}`).toBe(true);
        expect(Number.isFinite(f.y) && f.y >= 0, `y at tick ${t}`).toBe(true);
        expect(f.hp).toBeGreaterThanOrEqual(0);
        expect(f.hp).toBeLessThanOrEqual(f.def.stats.hp);
        expect(Math.abs(f.x)).toBeLessThanOrEqual(STAGE_HALF + 0.001);
      }
      if (livingOf(w, 0).length && livingOf(w, 1).length) sawBothSides = true;
    }
    expect(sawBothSides).toBe(true);
    expect(hits).toBeGreaterThan(0);
  });

  it('keeps simulation cost well inside the frame budget with twelve fighters', () => {
    const w = makeBattle(teams(6, 6), 7);
    const ctl = makeControl(w, 8);
    const t0 = performance.now();
    let ticks = 0;
    while (ticks < 1200) {
      if (w.matchOver !== null) break;
      advance(w, ctl, 0);
      ticks++;
    }
    const per = (performance.now() - t0) / ticks;
    // A frame at 60 fps is about 16.7 ms and the loop runs one tick per frame. The budget here is far looser
    // than the measured cost, so slow CI machines do not fail the test.
    expect(per).toBeLessThan(2);
  });
});

describe('team matches play to a result', () => {
  for (const [n, m] of [[1, 1], [2, 2], [3, 3], [6, 6], [1, 6], [4, 2]] as const) {
    it(`${n} v ${m} reaches a match result`, () => {
      const r = playCpu(teams(n, m), 11 + n * 10 + m, 60 * 600);
      expect(r.w.matchOver, `${n} v ${m} ticks ${r.ticks}`).not.toBeNull();
      expect(r.w.wins[0] + r.w.wins[1]).toBeGreaterThanOrEqual(2);
      expect(r.hits).toBeGreaterThan(0);
    });
  }
});

describe('knockout and elimination', () => {
  it('knocks out one fighter without ending the round while teammates live', () => {
    const w = makeBattle(teams(2, 2), 5);
    const victim = w.f[1]!;
    victim.hp = 0;
    const ev = advance(w, makeControl(w, 1), 0);
    expect(victim.state).toBe('ko');
    expect(ev.some((e) => e.t === 'ko' && e.who === victim.index)).toBe(true);
    expect(w.over).toBe(0);
    expect(w.matchOver).toBeNull();
    expect(w.wins).toEqual([0, 0]);
  });

  it('a knocked-out fighter is no longer a target or a hit victim', () => {
    const w = makeBattle(teams(2, 2), 5);
    const foe = w.f[1]!;
    foe.hp = 0;
    advance(w, makeControl(w, 1), 0);
    expect(alive(foe)).toBe(false);
    for (const f of w.f.filter((x) => x.side === 0)) {
      expect(targetOf(w, f)).not.toBe(foe);
    }
  });

  it('ends the round when a whole side is knocked out, and scores it', () => {
    const w = makeBattle(teams(3, 2), 5);
    for (const f of w.f.filter((x) => x.side === 1)) f.hp = 0;
    const ev = advance(w, makeControl(w, 1), 0);
    const round = ev.find((e) => e.t === 'round');
    expect(round).toMatchObject({ t: 'round', winner: 0 });
    expect(w.wins).toEqual([1, 0]);
    expect(w.over).toBeGreaterThan(0);
  });

  it('the match ends after two round wins, not after one team fighter falls', () => {
    const w = makeBattle(teams(3, 3), 5);
    const ctl = makeControl(w, 1);
    for (let round = 0; round < 2; round++) {
      for (const f of w.f.filter((x) => x.side === 1)) f.hp = 0;
      advance(w, ctl, 0);
      for (let i = 0; i < 400 && w.over > 0; i++) advance(w, ctl, 0);
    }
    expect(w.wins[0]).toBe(2);
    expect(w.matchOver).toBe(0);
  });

  it('on time, the side with more total health wins; equal totals draw', () => {
    const w = makeBattle(teams(2, 2), 5);
    w.timer = 1;
    w.f[0]!.hp = 500;
    w.f[2]!.hp = 500;
    w.f[1]!.hp = 300;
    w.f[3]!.hp = 100;
    advance(w, makeControl(w, 1), 0);
    expect(w.wins).toEqual([1, 0]);

    const d = makeBattle(teams(2, 2), 5);
    d.timer = 1;
    advance(d, makeControl(d, 1), 0);
    expect(d.wins).toEqual([0, 0]);
    expect(teamHp(d, 0)).toBeGreaterThan(0);
  });
});

describe('switching', () => {
  it('moves control to the next living teammate and wraps around', () => {
    const w = makeBattle(teams(3, 1), 1);
    expect(playerOf(w, 0)!.slot).toBe(0);
    expect(switchPlayer(w, 0)).toBe(true);
    expect(playerOf(w, 0)!.slot).toBe(1);
    expect(switchPlayer(w, 0)).toBe(true);
    expect(playerOf(w, 0)!.slot).toBe(2);
    expect(switchPlayer(w, 0)).toBe(true);
    expect(playerOf(w, 0)!.slot).toBe(0);
  });

  it('keeps exactly one player fighter on the side after each switch', () => {
    const w = makeBattle(teams(4, 1), 1);
    for (let i = 0; i < 6; i++) {
      switchPlayer(w, 0);
      expect(w.f.filter((f) => f.side === 0 && f.player).length).toBe(1);
    }
  });

  it('skips knocked-out teammates', () => {
    const w = makeBattle(teams(3, 1), 1);
    w.f[1]!.state = 'ko';
    switchPlayer(w, 0);
    expect(playerOf(w, 0)!.slot).toBe(2);
  });

  it('does nothing when there is no other living teammate', () => {
    const w = makeBattle(teams(1, 1), 1);
    expect(switchPlayer(w, 0)).toBe(false);
    expect(playerOf(w, 0)!.slot).toBe(0);
  });

  it('a SWITCH press from the keyboard switches once, then waits out the cooldown', () => {
    const w = makeBattle(teams(3, 1), 1);
    const ctl = makeControl(w, 1);
    controlBits(w, ctl, Btn.SWITCH);
    expect(playerOf(w, 0)!.slot).toBe(1);
    // Holding the key is one press, not many.
    controlBits(w, ctl, Btn.SWITCH);
    controlBits(w, ctl, Btn.SWITCH);
    expect(playerOf(w, 0)!.slot).toBe(1);
    // Release, then press again inside the cooldown: ignored.
    controlBits(w, ctl, 0);
    controlBits(w, ctl, Btn.SWITCH);
    expect(playerOf(w, 0)!.slot).toBe(1);
    for (let i = 0; i < SWITCH_COOLDOWN; i++) controlBits(w, ctl, 0);
    controlBits(w, ctl, 0);
    controlBits(w, ctl, Btn.SWITCH);
    expect(playerOf(w, 0)!.slot).toBe(2);
  });

  it('control passes to a living teammate when the player fighter is knocked out', () => {
    const w = makeBattle(teams(2, 1), 1);
    w.f[0]!.hp = 0;
    advance(w, makeControl(w, 1), 0);
    expect(w.f[0]!.state).toBe('ko');
    expect(playerOf(w, 0)!.slot).toBe(1);
  });

  it('the player bits drive the current primary and the CPU drives everyone else', () => {
    const w = makeBattle(teams(2, 1), 1);
    const ctl = makeControl(w, 1);
    const bits = controlBits(w, ctl, Btn.RIGHT);
    expect(bits[0]).toBe(Btn.RIGHT);
    expect(bits[1]! & ~0x1fff).toBe(0);
    switchPlayer(w, 0);
    const after = controlBits(w, ctl, Btn.LEFT);
    expect(after[1]).toBe(Btn.LEFT);
  });
});

describe('CPU behaviour in teams', () => {
  it('a CPU fighter presses toward the foe its team has chosen, not the nearest one', () => {
    // Side 0 is w.f[0..1] (the player's side); side 1 is w.f[2], the CPU. Two foes sit on opposite sides of it.
    const w = makeBattle(teams(2, 1), 1);
    const me = w.f[2]!;
    w.f[0]!.x = me.x - 40;
    w.f[1]!.x = me.x + 200;
    w.f[1]!.z = 0;
    const brain = makeBrain(me.def, 3);
    brain.cool = 9999;
    // The far foe is the chosen focus, so the CPU presses right toward it, not left toward the near one.
    const bits = think(w, brain, me.index, w.f[1]!.index);
    expect(bits & (Btn.LEFT | Btn.RIGHT)).toBe(Btn.RIGHT);
  });

  it('a CPU fighter reacts to an incoming attack from any foe, not just its target', () => {
    let guarded = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = makeBattle(teams(2, 1), seed);
      const me = w.f[2]!;
      const near = w.f[0]!;
      near.x = me.x - 60;
      w.f[1]!.x = me.x + 200;
      near.facing = 1;
      // The attacker is the foe nearest to the CPU: its move starts this tick.
      near.move = { id: 'probe', kind: 'light', clip: 'idle', total: 10 } as never;
      near.state = 'attack';
      const brain = makeBrain(me.def, seed);
      brain.cool = 9999;
      const bits = think(w, brain, me.index, w.f[1]!.index);
      if ((bits & (Btn.LEFT | Btn.RIGHT)) === Btn.LEFT) guarded++;
    }
    expect(guarded).toBeGreaterThan(0);
  });

  it('an assisting teammate joins attacks more often than one that is not assisting', () => {
    let withAssist = 0, without = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const w = makeBattle(teams(2, 1), seed);
      const me = w.f[2]!;
      w.f[0]!.x = me.x - 60;
      const a = makeBrain(me.def, seed);
      const b = makeBrain(me.def, seed);
      a.cool = 60;
      b.cool = 60;
      const x = think(w, a, me.index, undefined, true);
      const y = think(w, b, me.index, undefined, false);
      if (x & (Btn.LIGHT | Btn.HEAVY | Btn.SPECIAL | Btn.THROW | Btn.SUPER)) withAssist++;
      if (y & (Btn.LIGHT | Btn.HEAVY | Btn.SPECIAL | Btn.THROW | Btn.SUPER)) without++;
    }
    expect(withAssist).toBeGreaterThan(without);
  });

  it('teammates step apart instead of stacking on one spot', () => {
    let overlapTicks = 0;
    let total = 0;
    const w = makeBattle(teams(3, 3), 9);
    const ctl = makeControl(w, 10);
    for (let t = 0; t < 900 && w.matchOver === null; t++) {
      advance(w, ctl, 0);
      for (const side of [0, 1] as const) {
        const mates = livingOf(w, side);
        for (let i = 0; i < mates.length; i++) for (let j = i + 1; j < mates.length; j++) {
          const p = mates[i]!, q = mates[j]!;
          total++;
          // Fighters standing on the same spot would overlap almost fully. A little overlap is normal in a
          // brawl, so only near-complete stacking counts.
          if (Math.abs(p.x - q.x) < 6 && Math.abs(p.z - q.z) < 6 && p.y <= 0 && q.y <= 0) overlapTicks++;
        }
      }
    }
    expect(total).toBeGreaterThan(0);
    expect(overlapTicks / total).toBeLessThan(0.02);
  });

  it('every CPU decision is an input a player could press', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = makeBattle(teams(3, 3), seed);
      const ctl = makeControl(w, seed);
      for (let t = 0; t < 400 && w.matchOver === null; t++) {
        for (const bits of controlBits(w, ctl, 0)) expect(bits & ~0x1fff).toBe(0);
        advance(w, ctl, 0);
      }
    }
  });
});

describe('determinism', () => {
  it('the same teams, seed and inputs give the same battle', () => {
    const a = playCpu(teams(3, 2), 77, 1500);
    const b = playCpu(teams(3, 2), 77, 1500);
    expect(a.hash).toBe(b.hash);
    expect(a.ticks).toBe(b.ticks);
    expect(a.w.wins).toEqual(b.w.wins);
  });

  it('a different seed gives a different battle', () => {
    const a = playCpu(teams(3, 3), 77, 1500);
    const b = playCpu(teams(3, 3), 78, 1500);
    expect(a.hash).not.toBe(b.hash);
  });
});
