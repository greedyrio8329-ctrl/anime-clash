import { writeFileSync } from 'node:fs';
import { Raster } from './lib/raster.ts';
import { ChainSim, solve, type Pose, type Face } from './lib/rig.ts';
import { Canvas, blit, paletteFor } from './lib/preview.ts';
import * as T from './characters/tenka.model.ts';
const which = process.argv[2] ?? 'tenka';
const mod: any = which === 'tenka' ? T : await import('./characters/sumi.model.ts');
const model = mod[which];
const base: Pose = {
  root: [0, 0], spin: [0, 0, 0], hip: [-1, 48, 38, 4, 0], spine: [12, 14, 0], head: [-12, 4, 0],
  rh: [2, 60, 18], lh: [30, 60, -8], re: 10, le: 0, rf: [-16, 0, 6, 0, 42], lf: [14, 0, -5, 0, 12], rk: 0, lk: 0,
  wpn: [70, 0, 0, 0], wind: [0, 0], sq: [1, 1], face: 'fight',
};
const sc = 1.28;
const faces: Face[] = ['fight', 'calm', 'smile', 'shout', 'grit', 'hurt', 'closed'];
const c = new Canvas(48 * 4, 50 * 2);
faces.forEach((fc, i) => {
  const p = { ...base, face: fc };
  const r = new Raster(128, 162, 61, 148, 4, sc);
  const s = solve(p, model.body);
  const sim = new ChainSim(model.chains); sim.reset(s);
  for (let k = 0; k < 90; k++) sim.step(s, [0, 0]);
  model.draw(r, s, sim.points(), p);
  const f = r.resolve(); model.face(f, r, s, fc);
  const hp = r.project(s.head.o);
  blit(c, f, paletteFor(model.materials), (i % 4) * 48, Math.floor(i / 4) * 50, [Math.round(hp[0] - 24), Math.round(hp[1] - 27), 48, 50]);
});
writeFileSync('/tmp/view/face.png', c.png(7));
