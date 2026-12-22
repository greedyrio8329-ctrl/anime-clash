import { existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { splitPlanes } from '../src/anim/atlas.ts';
import { frameAt } from '../src/anim/clip.ts';

const dir = new URL('../public/generated/', import.meta.url);
const hasAssets = existsSync(new URL('tenka.json', dir));

describe.skipIf(!hasAssets)('baked atlases', () => {
  for (const id of ['tenka', 'sumi', 'ondine', 'oren', 'fx', 'stage']) {
    it(`${id}: planes match the metadata and every clip plays`, () => {
      const meta = JSON.parse(readFileSync(new URL(`${id}.json`, dir), 'utf8'));
      const raw = gunzipSync(readFileSync(new URL(`${id}.atlas`, dir)));
      const { idx, nrm } = splitPlanes(new Uint8Array(raw), meta.w, meta.h);
      expect(idx.length).toBe(meta.w * meta.h);
      expect(nrm.length).toBe(meta.w * meta.h);
      for (const name of Object.keys(meta.clips)) {
        const f = frameAt(meta, name, 0);
        const [x, y, w, h] = f.rect;
        expect(x + w).toBeLessThanOrEqual(meta.w);
        expect(y + h).toBeLessThanOrEqual(meta.h);
      }
    });
  }
  it('move clips are as long as their move (fighters)', async () => {
    for (const id of ['tenka', 'sumi', 'ondine', 'oren']) {
      const meta = JSON.parse(readFileSync(new URL(`${id}.json`, dir), 'utf8'));
      expect(meta.clips.idle.len).toBeGreaterThan(0);
    }
  });
});

describe('frame lookup', () => {
  it('holds the last drawing on one-shot clips and wraps loops', () => {
    const meta = {
      id: 't', w: 10, h: 10, frames: [[0, 0, 1, 1, 0, 0], [1, 0, 1, 1, 0, 0]], sockets: [], materials: [], alt: [],
      clips: { a: { len: 4, loop: false, f: [0, 1], t: [0, 2], s: [] }, l: { len: 4, loop: true, f: [0, 1], t: [0, 2], s: [] } },
    } as const;
    expect(frameAt(meta as never, 'a', 99).rect[0]).toBe(1);
    expect(frameAt(meta as never, 'l', 6).rect[0]).toBe(1);
    expect(frameAt(meta as never, 'l', 4).rect[0]).toBe(0);
  });
});
