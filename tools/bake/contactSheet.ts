/**
 * Review sheet: `npm run assets:sheet -- <character> [clip,clip,...] [out.png] [zoom]`
 * Draws every frame of the chosen clips exactly as the game lights them.
 */
import { writeFileSync } from 'node:fs';
import { bakeClip, type BakedFrame } from './lib/clip.ts';
import { Canvas, blit, paletteFor } from './lib/preview.ts';
import { roster } from './roster.ts';

const [who = 'tenka', which = '', out = 'contact-sheet.png', zoom = '1'] = process.argv.slice(2);
const entry = roster.find((r) => r.model.id === who);
if (!entry) throw new Error(`Unknown character "${who}". Try: ${roster.map((r) => r.model.id).join(', ')}`);
const ids = which ? which.split(',') : entry.clips.map((c) => c.id);
const rows = ids.map((id) => {
  const c = entry.clips.find((q) => q.id === id);
  if (!c) throw new Error(`No clip "${id}" on ${who}`);
  return { id, frames: bakeClip(entry.model, c) };
});
const pad = 5;
const width = (f: BakedFrame): number => f.w + pad;
const W = Math.max(...rows.map((r) => r.frames.reduce((s, f) => s + width(f), pad)));
const heights = rows.map((r) => Math.max(...r.frames.map((f) => Math.max(-f.oy, 0))) + Math.max(...r.frames.map((f) => Math.max(0, f.oy + f.h))) + pad);
const c = new Canvas(W, heights.reduce((a, b) => a + b, 0));
const pal = paletteFor(entry.model.materials);
let y = 0;
rows.forEach((r, i) => {
  const base = y + Math.max(...r.frames.map((f) => Math.max(-f.oy, 0)));
  for (let x = 0; x < W; x++) c.set(x, base, 78, 82, 120);
  let x = pad;
  for (const f of r.frames) {
    blit(c, { ...f, z: new Float32Array(0), group: new Uint8Array(0) }, pal, x, base + f.oy);
    x += width(f);
  }
  y += heights[i]!;
});
writeFileSync(out, c.png(Number(zoom)));
console.log(`${out}  ${c.w}x${c.h}  ${rows.map((r) => `${r.id}:${r.frames.length}`).join(' ')}`);
