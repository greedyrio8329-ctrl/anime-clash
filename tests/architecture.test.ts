import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Enforces the import rules in docs/ARCHITECTURE.md section 2. */
const ROOT = new URL('..', import.meta.url).pathname;
const RULES: Record<string, string[]> = {
  shared: [],
  sim: ['shared'],
  characters: ['sim', 'shared'],
  anim: ['shared'],
  audio: ['shared'],
  input: ['sim', 'shared'],
  render: ['anim', 'shared'],
  fx: ['render', 'anim', 'shared', 'sim'],
  ui: ['shared', 'sim'],
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('module boundaries', () => {
  for (const [mod, allowed] of Object.entries(RULES)) {
    it(`${mod} imports only ${allowed.join(', ') || 'itself'}`, () => {
      for (const f of files(join(ROOT, 'src', mod))) {
        const src = readFileSync(f, 'utf8');
        for (const m of src.matchAll(/from '(\.[^']+)'/g)) {
          const target = relative(join(ROOT, 'src'), join(f, '..', m[1]!)).split('/')[0]!;
          if (target === mod || target.endsWith('.ts')) continue;
          expect(allowed, `${relative(ROOT, f)} imports ${target}`).toContain(target);
        }
      }
    });
  }
  it('the simulation never touches DOM, audio or three.js', () => {
    for (const f of files(join(ROOT, 'src', 'sim'))) {
      const src = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/\bdocument\b|\bwindow\b|AudioContext|from 'three'/);
    }
  });
});
