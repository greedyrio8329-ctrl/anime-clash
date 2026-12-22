/**
 * Licence records for non-original fighters. A fighter that is not original can only be playable when it has
 * a record here, and the record's document exists under docs/licences/. The check runs in tests/roster.test.ts.
 *
 * The list is empty: no licence or written permission for any franchise character has been provided.
 */
export interface LicenceRecord {
  /** The fighter this record covers (a `CharacterDef.id`). */
  readonly id: string;
  /** Who granted the rights, as written in the document. */
  readonly holder: string;
  /** Path under the repository, for example docs/licences/<id>.md. */
  readonly document: string;
  /** What is covered: art, animation, audio, names, moves. */
  readonly covers: readonly string[];
}

export const LICENCES: readonly LicenceRecord[] = [];
