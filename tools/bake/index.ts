/**
 * Builds every generated asset into public/generated. Runs automatically before dev, build and test, and
 * skips itself when nothing it depends on has changed. `--force` rebuilds.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { bakeEffects } from './fx/index.ts';
import type { JobInput, JobOutput } from './job.ts';
import { type PackClip, packAtlas } from './lib/atlas.ts';
import type { BakedFrame } from './lib/clip.ts';
import { roster } from './roster.ts';
import { bakeStage } from './stage/index.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'public/generated');

/** Everything a baked asset can depend on. */
function sourceHash(): string {
  const h = createHash('sha1');
  const walk = (p: string): void => {
    if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) walk(join(p, f));
    else h.update(p.slice(root.length)).update(readFileSync(p));
  };
  for (const p of ['tools/bake', 'src/shared', 'src/characters', 'src/sim/hits.ts']) walk(join(root, p));
  return h.digest('hex');
}

const stamp = join(out, 'stamp.txt');
const hash = sourceHash();
if (!process.argv.includes('--force') && existsSync(stamp) && readFileSync(stamp, 'utf8') === hash) {
  console.log('Assets are up to date.');
  process.exit(0);
}

const started = Date.now();
mkdirSync(out, { recursive: true });
const write = (id: string, clips: PackClip[], m: Parameters<typeof packAtlas>[2], alt?: Parameters<typeof packAtlas>[3]): void => {
  const a = packAtlas(id, clips, m, alt);
  writeFileSync(join(out, `${id}.atlas`), a.bytes);
  writeFileSync(join(out, `${id}.json`), JSON.stringify(a.meta));
  console.log(`  ${id.padEnd(8)} ${clips.length} clips, ${a.meta.frames.length} drawings, ${a.meta.w}x${a.h}, ${(a.bytes.length / 1024).toFixed(0)} KB`);
};

console.log('Baking sprites...');
const queue: JobInput[] = roster.flatMap((r) => r.clips.map((c) => ({ who: r.model.id, clip: c.id })));
const done = new Map<string, BakedFrame[]>();
const total = queue.length;
await Promise.all(
  Array.from({ length: Math.max(1, Math.min(8, cpus().length)) }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL('./job.ts', import.meta.url), { workerData: 'bake' });
    const next = (): void => {
      const job = queue.shift();
      if (job) w.postMessage(job);
      else void w.terminate().then(() => resolve());
    };
    w.on('message', (r: JobOutput) => {
      done.set(`${r.who}/${r.clip}`, r.frames);
      if (done.size % 20 === 0) console.log(`  ${done.size}/${total} clips`);
      next();
    });
    w.on('error', reject);
    next();
  })),
);
for (const { model, clips } of roster) {
  write(model.id, clips.map((c) => ({ id: c.id, loop: !!c.loop, frames: done.get(`${model.id}/${c.id}`)! })), model.materials, model.altMaterials);
}
const fx = bakeEffects();
write('fx', fx.clips, fx.materials);
const stage = bakeStage();
write('stage', stage.clips, stage.materials);
writeFileSync(stamp, hash);
console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
