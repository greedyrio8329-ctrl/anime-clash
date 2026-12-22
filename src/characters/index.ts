import type { CharacterDef } from '../sim/types.ts';
import { sumi } from './sumi/index.ts';
import { tenka } from './tenka/index.ts';

/** Every playable fighter. Adding one means adding a folder and one line here. */
export const roster: readonly CharacterDef[] = [tenka, sumi];

export function character(id: string): CharacterDef {
  const c = roster.find((r) => r.id === id);
  if (!c) throw new Error(`Unknown character "${id}"`);
  return c;
}
