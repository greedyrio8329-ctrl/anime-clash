/** Small seeded generator (mulberry32). The only randomness in the simulation. */
export interface Rng {
  next(): number;
  state: number;
}

export function makeRng(seed: number): Rng {
  const r: Rng = {
    state: seed >>> 0,
    next(): number {
      r.state = (r.state + 0x6d2b79f5) >>> 0;
      let t = r.state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
  return r;
}
