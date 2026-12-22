import { readFile } from 'node:fs/promises';
import { FX } from '../../src/fx/catalog.ts';

/** Clip ids per sprite sheet, read from the baked metadata (written by npm run assets). */
export async function clipsOf(): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const id of ['tenka', 'sumi', 'ondine', 'oren', 'fx', 'stage']) {
    const meta = JSON.parse(await readFile(new URL(`../../public/generated/${id}.json`, import.meta.url), 'utf8')) as { clips: Record<string, unknown> };
    out[id] = Object.keys(meta.clips);
  }
  return out;
}

const SIM_NAMES = new Set(['spark', 'burst.gold', 'burst.pink', 'burst.cyan', 'dust.slam', 'ink.cast', 'ink.slam', 'ink.appear', 'ink.vanish', 'ink.wave', 'jet', 'muzzle', 'snap', 'wheel', 'inkcut', 'inkcut.big', 'sealburst', 'shellburst', 'thorns', 'ink', 'fuse', 'clash', 'guard', 'stroke', 'shell', 'poolborn', 'pool', 'step', 'dust', 'smoke', 'ring']);
export function FX_KNOWN(id: string): boolean {
  return (id in FX) || SIM_NAMES.has(id) && id in FX;
}
