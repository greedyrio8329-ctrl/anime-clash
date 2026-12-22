import type { AtlasMeta } from '../shared/atlas.ts';

/** A baked atlas split into its two planes: palette index, then packed normal. */
export interface LoadedAtlas {
  id: string;
  meta: AtlasMeta;
  idx: Uint8Array;
  nrm: Uint8Array;
}

export function splitPlanes(pixels: Uint8Array, w: number, h: number): { idx: Uint8Array; nrm: Uint8Array } {
  const n = w * h;
  if (pixels.length !== n * 2) throw new Error(`Atlas is ${pixels.length} bytes; expected ${n * 2}`);
  return { idx: pixels.subarray(0, n), nrm: pixels.subarray(n, n * 2) };
}

/** Loads /generated/<id>.json and the gzipped pixel planes. Works in any browser with DecompressionStream. */
export async function loadAtlas(id: string, base = '/generated/'): Promise<LoadedAtlas> {
  const metaRes = await fetch(`${base}${id}.json`);
  const binRes = await fetch(`${base}${id}.atlas`);
  if (!metaRes.ok || !binRes.ok || !binRes.body) throw new Error(`Could not load atlas "${id}". Run npm run assets.`);
  const meta = (await metaRes.json()) as AtlasMeta;
  const raw = new Uint8Array(await new Response(binRes.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return { id, meta, ...splitPlanes(raw, meta.w, meta.h) };
}
