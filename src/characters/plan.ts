/**
 * The current fourteen-entry plan: four original fighters and ten locked franchise entries. Metadata only.
 *
 * A planned fighter is shown on the select screen as a locked slot until it is playable. It becomes playable
 * only when all of these are true: its definition exists in `roster` (src/characters/index.ts), its art
 * loads and validates, and, if it is not an original fighter, a licence record exists in `LICENCES` with a
 * document in docs/licences/ (checked by tests/roster.test.ts).
 *
 * Nothing here is a claim that a character is implemented. Franchise characters are listed as blocked
 * because the repository holds no licence or written permission for them.
 */

export type Franchise = 'Original' | 'Dragon Ball' | 'One Piece' | 'Naruto' | 'Jujutsu Kaisen' | 'Hunter × Hunter';

/** Whether the fighter's name, design and moves are original to this project, or depend on a rights holder. */
export type Rights = 'original' | 'unlicensed';

export interface PlannedFighter {
  readonly id: string;
  readonly name: string;
  readonly franchise: Franchise;
  readonly rights: Rights;
  /** Development batch. 0 means already original and not part of the franchise batches. */
  readonly batch: 0 | 1 | 2 | 3 | 4 | 5;
}

/** Planned order: two fighters per batch, finished and tested before the next batch starts. */
export const ROSTER_PLAN: readonly PlannedFighter[] = [
  { id: 'tenka', name: 'Tenka Tamaya', franchise: 'Original', rights: 'original', batch: 0 },
  { id: 'sumi', name: 'Sumi Hayasaka', franchise: 'Original', rights: 'original', batch: 0 },
  { id: 'ondine', name: 'Ondine Marr', franchise: 'Original', rights: 'original', batch: 0 },
  { id: 'oren', name: 'Oren Pell', franchise: 'Original', rights: 'original', batch: 0 },
  { id: 'goku', name: 'Goku', franchise: 'Dragon Ball', rights: 'unlicensed', batch: 1 },
  { id: 'vegeta', name: 'Vegeta', franchise: 'Dragon Ball', rights: 'unlicensed', batch: 1 },
  { id: 'garp', name: 'Monkey D. Garp', franchise: 'One Piece', rights: 'unlicensed', batch: 2 },
  { id: 'whitebeard', name: 'Edward Newgate (Whitebeard)', franchise: 'One Piece', rights: 'unlicensed', batch: 2 },
  { id: 'naruto', name: 'Naruto Uzumaki', franchise: 'Naruto', rights: 'unlicensed', batch: 3 },
  { id: 'sasuke', name: 'Sasuke Uchiha', franchise: 'Naruto', rights: 'unlicensed', batch: 3 },
  { id: 'gojo', name: 'Gojo Satoru', franchise: 'Jujutsu Kaisen', rights: 'unlicensed', batch: 4 },
  { id: 'sukuna', name: 'Ryomen Sukuna', franchise: 'Jujutsu Kaisen', rights: 'unlicensed', batch: 4 },
  { id: 'gon', name: 'Gon Freecss', franchise: 'Hunter × Hunter', rights: 'unlicensed', batch: 5 },
  { id: 'netero', name: 'Isaac Netero', franchise: 'Hunter × Hunter', rights: 'unlicensed', batch: 5 },
];

/** Shown on a locked slot. Short, because it fits on a card. */
export const BLOCKED_SHORT = 'LICENCE NEEDED';

/** Shown in the preview for a locked slot. Says what is missing, not that the fighter is unfinished. */
export const BLOCKED_REASON =
  'Not available: this repository has no licence or written permission for this character. Authorised art, animation and audio are needed before it can be built.';

/** Planned fighters that are not yet in the playable roster. */
export function lockedSlots(playableIds: ReadonlySet<string>): readonly PlannedFighter[] {
  return ROSTER_PLAN.filter((p) => !playableIds.has(p.id));
}
