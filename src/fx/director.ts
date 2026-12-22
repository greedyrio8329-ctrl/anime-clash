import type { Draw } from '../render/renderer.ts';
import { FX } from './catalog.ts';

/** Most effects alive at once. Beyond this, the oldest one-shot effect is dropped to keep the battle readable. */
export const MAX_LIVE = 120;

/** A live effect: a clip started at `born` (sim tick) and played until it ends. */
interface Live {
  sheet: 'fx';
  clip: string;
  fam: number;
  scale: number;
  born: number;
  loop: boolean;
  len: number;
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
  follow?: () => { x: number; y: number; z: number; facing: 1 | -1 };
  until?: number;
}

/** Spawns and ages effects. Owns no rendering: it only produces draw items. */
export class Effects {
  private items: Live[] = [];
  constructor(private readonly lengthOf: (clip: string) => number) {}

  spawn(id: string, x: number, y: number, z: number, facing: 1 | -1, tick: number): void {
    const e = FX[id] ?? FX.spark!;
    const len = this.lengthOf(e.clip);
    // Keep the screen readable with many fighters: past the cap, the oldest one-shot effect makes way.
    if (this.items.length >= MAX_LIVE) {
      const k = this.items.findIndex((i) => !i.loop);
      if (k >= 0) this.items.splice(k, 1);
    }
    this.items.push({
      sheet: 'fx', clip: e.clip, fam: e.fam ?? 0, scale: e.scale ?? 1, born: tick, loop: !!e.loop, len, x, y, z, facing,
    });
  }

  /** Looping visuals (projectiles, ink pools) that live until `until` (sim tick). */
  attach(id: string, get: () => { x: number; y: number; z: number; facing: 1 | -1 } | null, tick: number, until: number): void {
    const e = FX[id] ?? FX.spark!;
    const p = get();
    if (!p) return;
    this.items.push({
      sheet: 'fx', clip: e.clip, fam: e.fam ?? 0, scale: e.scale ?? 1, born: tick, loop: true, len: this.lengthOf(e.clip),
      x: p.x, y: p.y, z: p.z, facing: p.facing, follow: () => get() ?? p, until,
    });
  }

  /** Draw items for this tick. Expired one-shot effects are dropped. */
  frame(tick: number): Draw[] {
    const out: Draw[] = [];
    this.items = this.items.filter((e) => {
      const age = tick - e.born;
      if (!e.loop && age >= e.len) return false;
      if (e.until !== undefined && tick >= e.until) return false;
      if (e.follow) {
        const p = e.follow();
        e.x = p.x; e.y = p.y; e.z = p.z; e.facing = p.facing;
      }
      out.push({ sheet: 'fx', clip: e.clip, ct: age, x: e.x, y: e.y, z: e.z, facing: e.facing, fam: e.fam, scale: e.scale });
      return true;
    });
    return out;
  }

  clear(): void {
    this.items = [];
  }

  get count(): number {
    return this.items.length;
  }
}
