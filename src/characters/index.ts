import type { CharacterDef } from '../sim/types.ts';
import { oren } from './oren/index.ts';
import { ondine } from './ondine/index.ts';
import { sumi } from './sumi/index.ts';
import { tenka } from './tenka/index.ts';

/** Every playable fighter. Adding one means adding a folder, its art, and one line here. */
export const roster: readonly CharacterDef[] = [tenka, sumi, ondine, oren];

export function character(id: string): CharacterDef {
  const c = roster.find((r) => r.id === id);
  if (!c) throw new Error(`Unknown character "${id}"`);
  return c;
}

/** The sound a fighter plays for a logical sound id. Ids without a slot play as they are. */
export function resolveSfx(def: CharacterDef, id: string): string {
  return def.sfx[id] ?? id;
}

export { MAX_TEAM, TEAM_SIZES, type Team, buildTeam, emptyTeam, teamOf, activeMembers, oneVsOne } from './team.ts';
export { validateCharacter } from './validate.ts';
