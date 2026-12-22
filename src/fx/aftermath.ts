/**
 * Battlefield aftermath: ground cracks, craters, shockwave rings, dust and debris left by heavy hits and
 * knockouts. Pure logic with no rendering. It only reads simulation events, so it cannot change combat.
 *
 * Coordinates: x runs along the stage, z is depth, y is height above the floor (stage units). Particles are
 * integrated once per simulation tick. Everything has a fixed lifetime and a per-kind budget, see lifecycle.ts.
 */
import { makeRng, type Rng } from '../sim/rng.ts';
import type { Event } from '../sim/world.ts';
import { Lifecycle, type Timed } from './lifecycle.ts';

/** Lifetimes in ticks (60 per second). */
export const CRACK_TTL = 360;
export const CRATER_TTL = 720;
export const SHOCK_TTL = 30;
export const DUST_TTL = 48;
export const DEBRIS_TTL = 96;

/** Budgets: the most of each kind alive at once. A single hit spawns only a few of each. */
export const MARK_BUDGET = { crack: { max: 14 }, crater: { max: 8 }, shock: { max: 4 } } as const;
export const PARTICLE_BUDGET = { dust: { max: 48 }, debris: { max: 40 } } as const;
export const MARK_TOTAL = 24;
export const PARTICLE_TOTAL = 80;

export type MarkKind = keyof typeof MARK_BUDGET;
export type ParticleKind = keyof typeof PARTICLE_BUDGET;

export interface Mark extends Timed {
  readonly kind: MarkKind;
  readonly x: number;
  readonly z: number;
  /** Scale of the mark, relative to a standard one. */
  readonly size: number;
  /** Shape seed, so a crack keeps its outline for its whole life. */
  readonly seed: number;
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
  dust: number;
  debris: number;
  evicted: number;
}

export class Aftermath {
  private readonly rng: Rng;
  private readonly marksLife: Lifecycle<Mark>;
  private readonly particlesLife: Lifecycle<Particle>;

  constructor(seed: number) {
    this.rng = makeRng(seed ^ 0x51ed);
    this.marksLife = new Lifecycle<Mark>(MARK_BUDGET, MARK_TOTAL);
    this.particlesLife = new Lifecycle<Particle>(PARTICLE_BUDGET, PARTICLE_TOTAL);
  }

  /** Reacts to one simulation event. Only landed hits and knockouts leave marks; blocked hits do not. */
  onEvent(e: Event, now: number): void {
    if (e.t === 'hit' && !e.blocked) {
      if (e.strength === 'heavy') this.heavyHit(e.x, e.z, now);
      else if (e.strength === 'massive') this.massiveHit(e.x, e.z, now);
    } else if (e.t === 'ko') {
      this.knockout(e.x, e.z, now);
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
      dust: this.particlesLife.countOf('dust'),
      debris: this.particlesLife.countOf('debris'),
      evicted: this.marksLife.evicted + this.particlesLife.evicted,
    };
  }

  clear(): void {
    this.marksLife.clear();
    this.particlesLife.clear();
  }

  private heavyHit(x: number, z: number, now: number): void {
    this.mark('crack', x, z, 0.8 + this.rng.next() * 0.4, now, CRACK_TTL);
    this.dust(x, z, 3, now, 0.6);
  }

  private massiveHit(x: number, z: number, now: number): void {
    this.mark('crater', x, z, 1, now, CRATER_TTL);
    this.mark('shock', x, z, 1, now, SHOCK_TTL);
    this.mark('crack', x + (this.rng.next() - 0.5) * 30, z, 1.2, now, CRACK_TTL);
    this.dust(x, z, 12, now, 1.2);
    this.debris(x, z, 10, now, 2.4);
  }

  private knockout(x: number, z: number, now: number): void {
    this.mark('crater', x, z, 1.2, now, CRATER_TTL);
    this.dust(x, z, 14, now, 1.4);
    this.debris(x, z, 8, now, 2.0);
  }

  private mark(kind: MarkKind, x: number, z: number, size: number, now: number, ttl: number): void {
    this.marksLife.add({ kind, x, z, size, seed: Math.floor(this.rng.next() * 1e9), born: now, ttl });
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
        size: 2 + this.rng.next() * 3,
        born: now,
        ttl: DEBRIS_TTL + Math.floor(this.rng.next() * 24),
      });
    }
  }
}
