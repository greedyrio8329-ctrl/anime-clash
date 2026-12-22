import type { CharacterDef } from '../sim/types.ts';

/** A team is up to six fighter slots. Today's 1v1 uses slot 0; 6v6 fills more slots with the same code. */
export const MAX_TEAM = 6;

export interface Team {
  /** Character ids in fight order. Empty slots are null. */
  readonly slots: readonly (string | null)[];
}

export function emptyTeam(): Team {
  return { slots: Array<string | null>(MAX_TEAM).fill(null) };
}

/** A team from ids in fight order. Unknown ids and more than MAX_TEAM members are rejected. */
export function teamOf(ids: readonly string[], known: readonly CharacterDef[]): Team {
  if (ids.length > MAX_TEAM) throw new Error(`A team holds at most ${MAX_TEAM} fighters; got ${ids.length}`);
  for (const id of ids) {
    if (!known.some((c) => c.id === id)) throw new Error(`Unknown character "${id}"`);
  }
  const slots: (string | null)[] = [...ids];
  while (slots.length < MAX_TEAM) slots.push(null);
  return { slots };
}

/** The fighters present in a team, in fight order. */
export function activeMembers(team: Team, known: readonly CharacterDef[]): CharacterDef[] {
  const out: CharacterDef[] = [];
  for (const id of team.slots) {
    if (id === null) continue;
    const c = known.find((r) => r.id === id);
    if (!c) throw new Error(`Unknown character "${id}"`);
    out.push(c);
  }
  return out;
}

/** The two single-fighter teams for a 1v1 match. */
export function oneVsOne(player: string, cpu: string, known: readonly CharacterDef[]): [Team, Team] {
  return [teamOf([player], known), teamOf([cpu], known)];
}

/** Team sizes a side can field. */
export const TEAM_SIZES = [1, 2, 3, 4, 5, 6] as const;

/**
 * A team of `size` fighters led by `lead`. The rest come from `pool` in roster order, wrapping around, so a
 * 6 v 6 with two roster fighters alternates them. Identities stay as defined: a repeated fighter is the same
 * character in another slot. Returns ids in fight order.
 */
export function buildTeam(lead: string, size: number, pool: readonly string[]): string[] {
  if (!Number.isInteger(size) || size < 1 || size > MAX_TEAM) throw new Error(`Team size must be 1 to ${MAX_TEAM}; got ${size}`);
  const start = pool.indexOf(lead);
  if (start < 0) throw new Error(`Unknown lead \"${lead}\"`);
  return Array.from({ length: size }, (_, k) => pool[(start + k) % pool.length]!);
}
