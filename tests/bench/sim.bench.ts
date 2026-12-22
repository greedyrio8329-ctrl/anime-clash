import { roster } from '../../src/characters/index.ts';
import { makeBrain, think } from '../../src/sim/cpu.ts';
import { makeWorld, step } from '../../src/sim/world.ts';

/** Measures simulation cost per tick for a CPU-vs-CPU match. Current scope is 1v1; see docs/ARCHITECTURE.md. */
const [a, b] = roster as [(typeof roster)[number], (typeof roster)[number]];
const matches = 40;
const t0 = performance.now();
let ticks = 0;
for (let m = 0; m < matches; m++) {
  const w = makeWorld(a, b, m + 1);
  const br = [makeBrain(a, m * 7 + 1), makeBrain(b, m * 13 + 1)] as const;
  while (w.matchOver === null && ticks < 1e9) {
    step(w, [think(w, br[0], 0), think(w, br[1], 1)]);
    ticks++;
  }
}
const ms = performance.now() - t0;
console.log(`${ticks} ticks in ${ms.toFixed(0)} ms: ${(ms * 1000 / ticks).toFixed(1)} µs per tick (1v1, CPU vs CPU)`);
