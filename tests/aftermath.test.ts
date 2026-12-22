import { describe, expect, it } from 'vitest';
import { roster } from '../src/characters/index.ts';
import {
  Aftermath, CRACK_TTL, CRATER_TTL, DEBRIS_TTL, DUST_TTL, EPIC_GAP, MARK_BUDGET, MARK_TOTAL, PARTICLE_BUDGET, PARTICLE_TOTAL,
  ENERGY_TTL, intensityOf,
} from '../src/fx/aftermath.ts';
import { Lifecycle, type Timed } from '../src/fx/lifecycle.ts';
import { CinematicCamera, NO_BEAT, SUPER_BEAT_TICKS, ULTIMATE_BEAT_TICKS, ShakeGate } from '../src/fx/camera.ts';
import { advance, makeControl } from '../src/sim/control.ts';
import type { Event } from '../src/sim/world.ts';
import { makeBattle } from '../src/sim/world.ts';
import type { CharacterDef } from '../src/sim/types.ts';

const pool = roster as CharacterDef[];
const hit = (strength: string, blocked = false): Event =>
  ({ t: 'hit', by: 0, victim: 1, from: 0, to: 2, strength, dmg: blocked ? 0 : 50, blocked, combo: 1, x: 10, z: 2 }) as Event;
const ko = (): Event => ({ t: 'ko', who: 2, side: 1, x: -20, z: 0 }) as Event;

interface Item extends Timed { id: number }

describe('lifecycle budgets', () => {
  it('evicts the oldest item of a kind when that kind is full', () => {
    const l = new Lifecycle<Item>({ a: { max: 2 } }, 10);
    l.add({ kind: 'a', born: 0, ttl: 99, id: 1 });
    l.add({ kind: 'a', born: 1, ttl: 99, id: 2 });
    l.add({ kind: 'a', born: 2, ttl: 99, id: 3 });
    expect(l.all.map((i) => i.id)).toEqual([2, 3]);
    expect(l.evicted).toBe(1);
  });

  it('keeps the global total under its cap', () => {
    const l = new Lifecycle<Item>({ a: { max: 50 }, b: { max: 50 } }, 5);
    for (let i = 0; i < 20; i++) l.add({ kind: i % 2 ? 'a' : 'b', born: i, ttl: 99, id: i });
    expect(l.count).toBe(5);
    expect(l.all.map((i) => i.id)).toEqual([15, 16, 17, 18, 19]);
  });

  it('removes expired items on prune and nothing else', () => {
    const l = new Lifecycle<Item>({ a: { max: 9 } }, 9);
    l.add({ kind: 'a', born: 0, ttl: 10, id: 1 });
    l.add({ kind: 'a', born: 5, ttl: 10, id: 2 });
    l.prune(9);
    expect(l.count).toBe(2);
    l.prune(10);
    expect(l.all.map((i) => i.id)).toEqual([2]);
    l.prune(15);
    expect(l.count).toBe(0);
  });

  it('refuses items of an unknown kind', () => {
    const l = new Lifecycle<Item>({ a: { max: 1 } }, 1);
    expect(l.add({ kind: 'zzz', born: 0, ttl: 1, id: 1 })).toBe(false);
    expect(l.count).toBe(0);
  });
});

describe('aftermath from events', () => {
  it('a light or medium hit leaves only a few dust puffs and no ground marks', () => {
    const a = new Aftermath(1);
    a.onEvent(hit('light'), 0);
    a.onEvent(hit('medium'), 0);
    expect(a.marks.length).toBe(0);
    expect(a.particles.length).toBeGreaterThan(0);
    expect(a.particles.length).toBeLessThanOrEqual(4);
  });

  it('a blocked hit leaves nothing, even a massive one', () => {
    const a = new Aftermath(1);
    a.onEvent(hit('massive', true), 0);
    expect(a.marks.length + a.particles.length).toBe(0);
  });

  it('a heavy hit leaves a crack and a little dust', () => {
    const a = new Aftermath(1);
    a.onEvent(hit('heavy'), 0);
    expect(a.stats().cracks).toBe(1);
    expect(a.stats().dust).toBeGreaterThan(0);
    expect(a.stats().craters).toBe(0);
  });

  it('a massive hit leaves a crater, a shockwave, cracks, dust and debris', () => {
    const a = new Aftermath(1);
    a.onEvent(hit('massive'), 0);
    const s = a.stats();
    expect(s.craters).toBe(1);
    expect(s.shocks).toBe(1);
    expect(s.cracks).toBeGreaterThan(0);
    expect(s.dust).toBeGreaterThan(0);
    expect(s.debris).toBeGreaterThan(0);
  });

  it('a knockout leaves a crater and debris', () => {
    const a = new Aftermath(1);
    a.onEvent(ko(), 0);
    expect(a.stats().craters).toBe(1);
    expect(a.stats().debris).toBeGreaterThan(0);
  });

  it('marks are placed where the event happened', () => {
    const a = new Aftermath(1);
    a.onEvent(hit('heavy'), 0);
    expect(a.marks[0]!.x).toBeCloseTo(10);
    expect(a.marks[0]!.z).toBeCloseTo(2);
  });

  it('is deterministic for the same seed and events', () => {
    const run = () => {
      const a = new Aftermath(42);
      for (let t = 0; t < 200; t++) {
        if (t % 17 === 0) a.onEvent(hit('massive'), t);
        a.step(t);
      }
      return JSON.stringify(a.particles.map((p) => [p.x, p.y, p.z]));
    };
    expect(run()).toBe(run());
  });
});

describe('aftermath lifetime and cleanup', () => {
  it('every effect is gone once its lifetime is over', () => {
    const a = new Aftermath(7);
    a.onEvent(hit('massive'), 0);
    a.onEvent(ko(), 0);
    for (let t = 0; t <= CRATER_TTL + 40; t++) a.step(t);
    expect(a.stats()).toMatchObject({ cracks: 0, craters: 0, shocks: 0, dust: 0, debris: 0 });
    expect(a.marks.length + a.particles.length).toBe(0);
  });

  it('cracks outlast the dust, and craters outlast the cracks', () => {
    const a = new Aftermath(7);
    a.onEvent(hit('heavy'), 0);
    a.onEvent(ko(), 0);
    for (let t = 0; t <= DUST_TTL + 20; t++) a.step(t);
    // Dust lives at most DUST_TTL + 11 ticks, so it is all gone by now.
    expect(a.stats().dust).toBe(0);
    expect(a.stats().cracks).toBe(1);
    for (let t = DUST_TTL + 21; t <= CRACK_TTL + 1; t++) a.step(t);
    expect(a.stats().cracks).toBe(0);
    expect(a.stats().craters).toBe(1);
    for (let t = CRACK_TTL + 2; t <= CRATER_TTL + 1; t++) a.step(t);
    expect(a.stats().craters).toBe(0);
  });

  it('debris falls to the floor and bounces, never below it', () => {
    const a = new Aftermath(3);
    a.onEvent(ko(), 0);
    for (let t = 0; t < DEBRIS_TTL; t++) {
      a.step(t);
      for (const p of a.particles) if (p.kind === 'debris') expect(p.y).toBeGreaterThanOrEqual(0);
    }
  });

  it('a flood of massive hits from twelve fighters stays inside the budgets', () => {
    const a = new Aftermath(9);
    let maxMarks = 0, maxParticles = 0;
    for (let t = 0; t < 1200; t++) {
      // Twelve fighters, each landing a massive hit every 20 ticks, plus a knockout every 90 ticks.
      if (t % 20 < 12) a.onEvent(hit('massive'), t);
      if (t % 90 === 0) a.onEvent(ko(), t);
      a.step(t);
      maxMarks = Math.max(maxMarks, a.marks.length);
      maxParticles = Math.max(maxParticles, a.particles.length);
    }
    expect(maxMarks).toBeLessThanOrEqual(MARK_TOTAL);
    expect(maxParticles).toBeLessThanOrEqual(PARTICLE_TOTAL);
    expect(a.stats().evicted).toBeGreaterThan(0);
  });
});

describe('shake gate', () => {
  it('drops a shake that comes too soon after the last one', () => {
    const g = new ShakeGate(6, 5);
    expect(g.allow(2, 0)).toBe(2);
    expect(g.allow(2, 3)).toBe(0);
    expect(g.dropped).toBe(1);
    expect(g.allow(2, 6)).toBe(2);
  });

  it('caps the power of an accepted shake', () => {
    const g = new ShakeGate(6, 5);
    expect(g.allow(12, 0)).toBe(5);
  });

  it('ignores zero power', () => {
    expect(new ShakeGate().allow(0, 0)).toBe(0);
  });
});

describe('cinematic camera', () => {
  it('starts at no beat and returns to it', () => {
    const c = new CinematicCamera();
    expect(c.view(0)).toEqual(NO_BEAT);
    expect(c.active).toBe(false);
  });

  it('a super pushes in and then returns to normal framing within its length', () => {
    const c = new CinematicCamera();
    c.activate('super', 50, 100);
    expect(c.view(100 + 5).zoom).toBeGreaterThan(1);
    expect(c.view(100 + 5).focusX).toBe(50);
    const end = c.view(100 + SUPER_BEAT_TICKS);
    expect(end).toEqual(NO_BEAT);
    expect(c.active).toBe(false);
  });

  it('an ultimate pushes further but is still bounded', () => {
    const sup = new CinematicCamera();
    const ult = new CinematicCamera();
    sup.activate('super', 0, 0);
    ult.activate('ultimate', 0, 0);
    expect(ult.view(4).zoom).toBeGreaterThan(sup.view(4).zoom);
    expect(ult.view(ULTIMATE_BEAT_TICKS).zoom).toBe(1);
    expect(ULTIMATE_BEAT_TICKS).toBeLessThanOrEqual(90);
  });

  it('a massive hit gives a short punch that does not replace a running activation', () => {
    const c = new CinematicCamera();
    c.activate('ultimate', 0, 0);
    c.impact(30, 10);
    expect(c.view(10).phase).toBe('activate');
    const d = new CinematicCamera();
    d.impact(30, 0);
    expect(d.view(1).phase).toBe('impact');
    expect(d.view(40)).toEqual(NO_BEAT);
  });
});

describe('simulation events carry positions', () => {
  it('every hit and knockout event has finite x and z in a real match', () => {
    const w = makeBattle([[pool[0]!], [pool[1]!]], 5);
    const ctl = makeControl(w, 5);
    let seen = 0;
    for (let t = 0; t < 60 * 90 && w.matchOver === null; t++) {
      for (const e of advance(w, ctl, 0)) {
        if (e.t === 'hit' || e.t === 'ko') {
          seen++;
          expect(Number.isFinite(e.x)).toBe(true);
          expect(Number.isFinite(e.z)).toBe(true);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('six versus six aftermath from a real battle', () => {
  it('a full 6 v 6 round stays inside the budgets and every effect is cleaned up afterwards', () => {
    const defs = [0, 1].map(() => Array.from({ length: 6 }, (_, i) => pool[i % 2]!));
    const w = makeBattle(defs as CharacterDef[][], 31);
    const ctl = makeControl(w, 32);
    const a = new Aftermath(31);
    let maxMarks = 0, maxParticles = 0, sawAny = false;
    for (let t = 0; t < 60 * 99 && w.matchOver === null; t++) {
      for (const e of advance(w, ctl, 0)) {
        a.onEvent(e, w.tick);
        if (e.t === 'hit' && !e.blocked && (e.strength === 'heavy' || e.strength === 'massive')) sawAny = true;
      }
      a.step(w.tick);
      maxMarks = Math.max(maxMarks, a.marks.length);
      maxParticles = Math.max(maxParticles, a.particles.length);
    }
    expect(sawAny).toBe(true);
    expect(maxMarks).toBeLessThanOrEqual(MARK_TOTAL);
    expect(maxParticles).toBeLessThanOrEqual(PARTICLE_TOTAL);
    // Stop the battle and let the longest-lived effect expire.
    for (let t = w.tick + 1; t <= w.tick + CRATER_TTL + DEBRIS_TTL + 40; t++) a.step(t);
    expect(a.marks.length + a.particles.length).toBe(0);
  });
});


const landed = (strength: string, by: 0 | 1, move?: 'light' | 'special' | 'super' | 'ultimate', x = 10): Event =>
  ({ t: 'hit', by, victim: by === 0 ? 1 : 0, from: 0, to: 2, strength, dmg: 50, blocked: false, combo: 1, x, z: 2, move }) as Event;

describe('intensity tiers', () => {
  it('maps strength and move kind to a tier, with move kind taking priority', () => {
    expect(intensityOf('light', 'light')).toBe('normal');
    expect(intensityOf('medium', undefined)).toBe('normal');
    expect(intensityOf('heavy', 'heavy')).toBe('heavy');
    expect(intensityOf('massive', 'light')).toBe('massive');
    expect(intensityOf('light', 'special')).toBe('special');
    expect(intensityOf('heavy', 'super')).toBe('super');
    expect(intensityOf('massive', 'ultimate')).toBe('ultimate');
  });

  it('each tier leaves a larger set than the one below it', () => {
    const count = (ev: Event): number => {
      const a = new Aftermath(7);
      a.onEvent(ev, 0);
      return a.marks.length * 10 + a.particles.length;
    };
    const normal = count(landed('light', 0, 'light'));
    const heavy = count(landed('heavy', 0));
    const massive = count(landed('massive', 0));
    const special = count(landed('light', 0, 'special'));
    const ultimate = count(landed('massive', 0, 'ultimate'));
    expect(normal).toBeLessThan(heavy);
    expect(heavy).toBeLessThan(massive);
    expect(special).toBeGreaterThan(heavy);
    expect(ultimate).toBeGreaterThan(massive);
    expect(ultimate).toBeGreaterThan(special);
  });

  it('a special leaves lingering energy in the attacker\'s colour', () => {
    const a = new Aftermath(3);
    a.onEvent(landed('light', 1, 'special'), 0);
    const energy = a.marks.filter((m) => m.kind === 'energy');
    expect(energy.length).toBe(1);
    expect(energy[0]!.side).toBe(1);
    expect(energy[0]!.ttl).toBe(ENERGY_TTL);
  });
});

describe('super and ultimate payouts', () => {
  it('an ultimate pays its large set once; further hits of the same activation are only specials', () => {
    const a = new Aftermath(5);
    a.onEvent(landed('massive', 0, 'ultimate'), 100);
    const afterFirst = a.marks.length;
    a.onEvent(landed('massive', 0, 'ultimate'), 110);
    a.onEvent(landed('massive', 0, 'ultimate'), 120);
    expect(a.epics).toBe(1);
    expect(a.landed.ultimate).toBe(1);
    expect(a.landed.special).toBe(2);
    expect(a.marks.length).toBeLessThanOrEqual(afterFirst + 4);
  });

  it('a new activation after the gap pays out again', () => {
    const a = new Aftermath(5);
    a.onEvent(landed('massive', 0, 'ultimate'), 100);
    a.onEvent(landed('massive', 0, 'ultimate'), 100 + EPIC_GAP + 1);
    expect(a.epics).toBe(2);
  });

  it('the two sides do not share the once-per-activation rule', () => {
    const a = new Aftermath(5);
    a.onEvent(landed('heavy', 0, 'super'), 50);
    a.onEvent(landed('heavy', 1, 'super'), 51);
    expect(a.epics).toBe(2);
  });

  it('an ultimate staggers three shockwaves, so they do not all appear at once', () => {
    const a = new Aftermath(9);
    a.onEvent(landed('massive', 0, 'ultimate'), 0);
    const shocks = a.marks.filter((m) => m.kind === 'shock');
    expect(shocks.length).toBe(3);
    expect(new Set(shocks.map((m) => m.born)).size).toBe(3);
    expect(a.marks.filter((m) => m.kind === 'crack').length).toBeGreaterThanOrEqual(6);
  });

  it('a whiffed super or ultimate leaves nothing, because the payout needs a landed hit', () => {
    const a = new Aftermath(9);
    a.step(10);
    expect(a.marks.length + a.particles.length).toBe(0);
    expect(a.epics).toBe(0);
  });
});

describe('budgets under heavy spam', () => {
  it('a long run of ultimates and specials from both sides never exceeds the budgets, then clears', () => {
    const a = new Aftermath(11);
    let peakMarks = 0, peakParticles = 0;
    let t = 0;
    for (; t < 60 * 60; t++) {
      if (t % 3 === 0) a.onEvent(landed('massive', (t / 3) % 2 === 0 ? 0 : 1, 'ultimate', (t % 9) * 20 - 80), t);
      if (t % 5 === 0) a.onEvent(landed('massive', t % 2 === 0 ? 0 : 1, 'special', (t % 7) * 20 - 60), t);
      a.step(t);
      peakMarks = Math.max(peakMarks, a.marks.length);
      peakParticles = Math.max(peakParticles, a.particles.length);
      for (const kind of Object.keys(MARK_BUDGET) as Array<keyof typeof MARK_BUDGET>) {
        expect(a.marks.filter((m) => m.kind === kind).length).toBeLessThanOrEqual(MARK_BUDGET[kind].max);
      }
      for (const kind of Object.keys(PARTICLE_BUDGET) as Array<keyof typeof PARTICLE_BUDGET>) {
        expect(a.particles.filter((p) => p.kind === kind).length).toBeLessThanOrEqual(PARTICLE_BUDGET[kind].max);
      }
    }
    expect(peakMarks).toBeLessThanOrEqual(MARK_TOTAL);
    expect(peakParticles).toBeLessThanOrEqual(PARTICLE_TOTAL);
    expect(a.stats().evicted).toBeGreaterThan(0);
    // Stop the spam and let everything expire.
    for (let k = 0; k < 60 * 20; k++) a.step(t + k);
    expect(a.marks.length + a.particles.length).toBe(0);
  });
});
