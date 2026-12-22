/**
 * Battlefield aftermath: ground cracks, craters, shockwave rings, lingering energy, dust and debris left by
 * landed hits and knockouts. Pure logic with no rendering. It only reads simulation events, so it cannot change
 * combat.
 *
 * Intensity tiers, from weakest to strongest. A landed blocked hit leaves nothing.
 *   normal    light or medium hit: a few dust puffs, no marks
 *   heavy     heavy hit: a crack, dust and a few chips
 *   massive   massive hit: crater, shockwave, two cracks, dust and debris
 *   special   special move hit: a lingering energy scorch in the attacker's team colour, a crack, dust and debris
 *   super     super move, first landed hit of an activation: large crater, two staggered shockwaves, energy
 *   ultimate  ultimate, first landed hit of an activation: the largest set, with radiating cracks and three shockwaves
 *
 * A super or ultimate pays out its large set only once per activation: later hits of the same move use the
 * special tier. A move that whiffs leaves nothing.
 *
 * Coordinates: x runs along the stage, z is depth, y is height above the floor (stage units). Particles are
 * integrated once per simulation tick. Everything has a fixed lifetime and a per-kind budget, see lifecycle.ts.
 */
import { makeRng, type Rng } from '../sim/rng.ts';
import type { Event } from '../sim/world.ts';
import type { MoveDef } from '../sim/types.ts';
import { Lifecycle, type Timed } from './lifecycle.ts';

/** Lifetimes in ticks (60 per second). */
export const CRACK_TTL = 360;
export const CRATER_TTL = 720;
export const SHOCK_TTL = 40;
export const DUST_TTL = 48;
export const DEBRIS_TTL = 96;
export const ENERGY_TTL = 240;
/** Ticks after a super or ultimate payout during which the same side gets only the special tier. */
export const EPIC_GAP = 90;

/**
 * Budgets: the most of each kind alive at once. The totals are a hard ceiling on top of them, so a 6 v 6
 * brawl cannot grow the effect count without limit. Oldest items are evicted first.
 */
export const MARK_BUDGET = {
  crack: { max: 18 },
  crater: { max: 8 },
  shock: { max: 8 },
  energy: { max: 6 },
} as const;
export const PARTICLE_BUDGET = { dust: { max: 40 }, debris: { max: 32 } } as const;
export const MARK_TOTAL = 36;
export const PARTICLE_TOTAL = 72;

export type MarkKind = keyof typeof MARK_BUDGET;
export type ParticleKind = keyof typeof PARTICLE_BUDGET;
export type Intensity = 'normal' | 'heavy' | 'massive' | 'special' | 'super' | 'ultimate';

export interface Mark extends Timed {
  readonly kind: MarkKind;
  readonly x: number;
  readonly z: number;
  /** Scale of the mark, relative to a standard one. */
  readonly size: number;
  /** Shape seed, so a crack keeps its outline for its whole life. */
  readonly seed: number;
  /** Team of the attacker. Only energy marks use it, for their colour. */
  readonly side: 0 | 1;
}

export interface Particle extends Timed {
  readonly kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Visual size in stage units. */
  readonly size: number;
}

export interface AftermathStats {
  cracks: number;
  craters: number;
  shocks: number;
  energy: number;
  dust: number;
  debris: number;
  evicted: number;
}

/** Which tier a landed hit gets. Pure, so it can be tested directly. */
export function intensityOf(strength: string, move: MoveDef['kind'] | undefined): Intensity {
  if (move === 'ultimate') return 'ultimate';
  if (move === 'super') return 'super';
  if (move === 'special') return 'special';
  if (strength === 'massive') return 'massive';
  if (strength === 'heavy') return 'heavy';
  return 'normal';
}

export class Aftermath {
  private readonly rng: Rng;
  private readonly marksLife: Lifecycle<Mark>;
  private readonly particlesLife: Lifecycle<Particle>;
  /** Tick of the last super or ultimate payout per side, for the once-per-activation rule. */
  private readonly lastEpic: [number, number] = [-Infinity, -Infinity];
  /** Landed hits per tier, and how many super or ultimate payouts happened. For stats and tests. */
  readonly landed: Record<Intensity, number> = {
    normal: 0, heavy: 0, massive: 0, special: 0, super: 0, ultimate: 0,
  };
  epics = 0;

  constructor(seed: number) {
    this.rng = makeRng(seed ^ 0x51ed);
    this.marksLife = new Lifecycle<Mark>(MARK_BUDGET, MARK_TOTAL);
    this.particlesLife = new Lifecycle<Particle>(PARTICLE_BUDGET, PARTICLE_TOTAL);
  }

  /** Reacts to one simulation event. Blocked hits leave nothing. */
  onEvent(e: Event, now: number): void {
    if (e.t === 'hit' && !e.blocked) {
      this.landedHit(e.by, e.x, e.z, e.strength, e.move, now);
    } else if (e.t === 'ko') {
      this.knockout(e.side, e.x, e.z, now);
    }
  }

  /** Advances particles one tick and removes whatever has expired. */
  step(now: number): void {
    this.marksLife.prune(now);
    this.particlesLife.prune(now);
    for (const p of this.particlesLife.all) {
      if (p.kind === 'dust') {
        p.vx *= 0.96;
        p.vz *= 0.96;
        p.vy = Math.max(0.05, p.vy * 0.97 + 0.01);
      } else {
        p.vy -= 0.42;
        p.x += p.vx;
        p.z += p.vz;
        p.y += p.vy;
        if (p.y < 0) {
          p.y = 0;
          p.vy = -p.vy * 0.35;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
        p.vx *= 0.98;
        p.vz *= 0.98;
        continue;
      }
      p.x += p.vx;
      p.z += p.vz;
      p.y += p.vy;
    }
  }

  get marks(): readonly Mark[] {
    return this.marksLife.all;
  }

  get particles(): readonly Particle[] {
    return this.particlesLife.all;
  }

  stats(): AftermathStats {
    return {
      cracks: this.marksLife.countOf('crack'),
      craters: this.marksLife.countOf('crater'),
      shocks: this.marksLife.countOf('shock'),
      energy: this.marksLife.countOf('energy'),
      dust: this.particlesLife.countOf('dust'),
      debris: this.particlesLife.countOf('debris'),
      evicted: this.marksLife.evicted + this.particlesLife.evicted,
    };
  }

  clear(): void {
    this.marksLife.clear();
    this.particlesLife.clear();
  }

  private landedHit(side: 0 | 1, x: number, z: number, strength: string, move: MoveDef['kind'] | undefined, now: number): void {
    let tier = intensityOf(strength, move);
    if (tier === 'super' || tier === 'ultimate') {
      if (now - this.lastEpic[side] < EPIC_GAP) {
        tier = 'special';
      } else {
        this.lastEpic[side] = now;
        this.epics++;
      }
    }
    this.landed[tier]++;
    switch (tier) {
      case 'normal':
        this.dust(x, z, 2, now, 0.4);
        break;
      case 'heavy':
        this.mark('crack', x, z, 1.1, now, CRACK_TTL, side);
        this.dust(x, z, 5, now, 0.8);
        this.debris(x, z, 3, now, 1.6);
        break;
      case 'massive':
        this.mark('crater', x, z, 1, now, CRATER_TTL, side);
        this.mark('shock', x, z, 1, now, SHOCK_TTL, side);
        this.mark('crack', x + (this.rng.next() - 0.5) * 30, z, 1.3, now, CRACK_TTL, side);
        this.mark('crack', x, z, 1, now, CRACK_TTL, side);
        this.dust(x, z, 12, now, 1.2);
        this.debris(x, z, 10, now, 2.4);
        break;
      case 'special':
        this.energy(x, z, side, 1.2, now, ENERGY_TTL);
        this.mark('crack', x, z, 1.2, now, CRACK_TTL, side);
        this.dust(x, z, 8, now, 1.0);
        this.debris(x, z, 4, now, 1.8);
        break;
      case 'super':
        this.mark('crater', x, z, 1.4, now, CRATER_TTL, side);
        this.mark('shock', x, z, 1.2, now, SHOCK_TTL, side);
        this.mark('shock', x, z, 1.6, now + 10, SHOCK_TTL, side);
        this.radialCracks(x, z, 3, 1.6, now, side);
        this.energy(x, z, side, 1.5, now, ENERGY_TTL + 60);
        this.dust(x, z, 16, now, 1.6);
        this.debris(x, z, 12, now, 2.6);
        break;
      case 'ultimate':
        this.mark('crater', x, z, 1.9, now, CRATER_TTL, side);
        this.mark('shock', x, z, 1.4, now, SHOCK_TTL, side);
        this.mark('shock', x, z, 1.9, now + 12, SHOCK_TTL, side);
        this.mark('shock', x, z, 2.4, now + 24, SHOCK_TTL, side);
        this.radialCracks(x, z, 6, 1.8, now, side);
        this.energy(x, z, side, 2.2, now, ENERGY_TTL + 60);
        this.dust(x, z, 28, now, 2.2);
        this.debris(x, z, 20, now, 3.2);
        break;
    }
  }

  private knockout(side: 0 | 1, x: number, z: number, now: number): void {
    this.mark('crater', x, z, 1.2, now, CRATER_TTL, side);
    this.dust(x, z, 14, now, 1.4);
    this.debris(x, z, 8, now, 2.0);
  }

  /** Several cracks spread along the stage, for the big moves. */
  private radialCracks(x: number, z: number, n: number, size: number, now: number, side: 0 | 1): void {
    const spread = 60 + n * 14;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      this.mark('crack', x + t * spread, z + (this.rng.next() - 0.5) * 12, size * (0.85 + this.rng.next() * 0.3), now, CRACK_TTL, side);
    }
  }

  private energy(x: number, z: number, side: 0 | 1, size: number, now: number, ttl: number): void {
    this.mark('energy', x, z, size, now, ttl, side);
  }

  private mark(kind: MarkKind, x: number, z: number, size: number, born: number, ttl: number, side: 0 | 1): void {
    this.marksLife.add({ kind, x, z, size, seed: Math.floor(this.rng.next() * 1e9), side, born, ttl });
  }

  private dust(x: number, z: number, n: number, now: number, power: number): void {
    for (let i = 0; i < n; i++) {
      this.particlesLife.add({
        kind: 'dust',
        x: x + (this.rng.next() - 0.5) * 40,
        y: 0,
        z: z + (this.rng.next() - 0.5) * 20,
        vx: (this.rng.next() - 0.5) * power,
        vy: 0.4 + this.rng.next() * power * 0.5,
        vz: (this.rng.next() - 0.5) * 0.4,
        size: 10 + this.rng.next() * 10,
        born: now,
        ttl: DUST_TTL + Math.floor(this.rng.next() * 12),
      });
    }
  }

  private debris(x: number, z: number, n: number, now: number, power: number): void {
    for (let i = 0; i < n; i++) {
      this.particlesLife.add({
        kind: 'debris',
        x: x + (this.rng.next() - 0.5) * 30,
        y: 10 + this.rng.next() * 20,
        z: z + (this.rng.next() - 0.5) * 16,
        vx: (this.rng.next() - 0.5) * power * 2,
        vy: 1 + this.rng.next() * power,
        vz: (this.rng.next() - 0.5) * 0.8,
        size: 3 + this.rng.next() * 4,
        born: now,
        ttl: DEBRIS_TTL + Math.floor(this.rng.next() * 24),
      });
    }
  }
}
