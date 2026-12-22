# Roster status

The current roster plan has **14 entries: four playable original fighters and ten locked franchise-character entries**. The live definitions are in `src/characters/index.ts`; the plan is in `src/characters/plan.ts`; `tests/roster.test.ts` checks their consistency.

The initial crossover target contained ten franchise characters alongside the two original prototype fighters. Original Batch A added Ondine and Oren, so the current select-screen plan is now 14 entries. If the product target must remain exactly twelve total characters, that count needs a separate design decision; this document reports the current code, not the earlier target.

## Status

| Slot | Fighter | Franchise | Rights state | Batch | Current status |
|------|---------|-----------|--------------|-------|----------------|
| 1 | Tenka Tamaya | Original | Original | — | **Playable** |
| 2 | Sumi Hayasaka | Original | Original | — | **Playable** |
| 3 | Ondine Marr | Original | Original | A | **Playable** |
| 4 | Oren Pell | Original | Original | A | **Playable** |
| 5 | Goku | Dragon Ball | No permission recorded | 1 | Locked |
| 6 | Vegeta | Dragon Ball | No permission recorded | 1 | Locked |
| 7 | Monkey D. Garp | One Piece | No permission recorded | 2 | Locked |
| 8 | Edward Newgate (Whitebeard) | One Piece | No permission recorded | 2 | Locked |
| 9 | Naruto Uzumaki | Naruto | No permission recorded | 3 | Locked |
| 10 | Sasuke Uchiha | Naruto | No permission recorded | 3 | Locked |
| 11 | Gojo Satoru | Jujutsu Kaisen | No permission recorded | 4 | Locked |
| 12 | Ryomen Sukuna | Jujutsu Kaisen | No permission recorded | 4 | Locked |
| 13 | Gon Freecss | Hunter × Hunter | No permission recorded | 5 | Locked |
| 14 | Isaac Netero | Hunter × Hunter | No permission recorded | 5 | Locked |

**Playable: 4 of 14.** Tenka, Sumi, Ondine and Oren are original project characters. The ten franchise rows are plan metadata only: they have no playable definitions or franchise art in this branch.

A locked entry cannot be selected to start a match. The select screen communicates its unavailable state rather than substituting another character.

## Original Batch A

Batch A is implemented in the current development branch:

- **Ondine Marr — the Undertow:** pull and spacing-control fighter. Her TIDE gauge fills from combat events; a full-gauge special can become a stronger surge. Her model, animation clips, moves, synthesised sound slots and CPU preferences are registered.
- **Oren Pell — the Quarrymason:** heavy anchor fighter. His GRAIN gauge fills through blocking and taking hits; a full-gauge heavy gets a stronger stagger payoff. Stone Stance uses timed super armour, not invulnerability. His model, clips, moves, sound slots and CPU preferences are registered.

Source folders: `src/characters/ondine/`, `src/characters/oren/`; procedural art: `tools/bake/characters/ondine.*`, `tools/bake/characters/oren.*`. The asset baker registers both in `tools/bake/roster.ts`.

## Locked franchise entries

The ten franchise entries remain in the plan so the intended roster is visible, but they are not implemented. No franchise sprites, episode frames, voice recordings, soundtrack or copied character art are included in the playable roster.

A future implementation must be based on appropriate authorisation and asset provenance for the intended use. Do not create a false licence record or mark an entry playable merely because a name appears in the plan.

## Batches

| Batch | Fighters | Status |
|-------|----------|--------|
| A (original) | Ondine Marr, Oren Pell | **Implemented and registered as playable** |
| 1 | Goku, Vegeta | Locked; no permission recorded |
| 2 | Monkey D. Garp, Edward Newgate | Locked; no permission recorded |
| 3 | Naruto Uzumaki, Sasuke Uchiha | Locked; no permission recorded |
| 4 | Gojo Satoru, Ryomen Sukuna | Locked; no permission recorded |
| 5 | Gon Freecss, Isaac Netero | Locked; no permission recorded |

A playable character is counted only when its definition is in the live roster, its baked art loads and validates, and its selection and match flows pass tests.

## Adding a future authorised fighter

1. Verify and document the relevant permission or licence in `docs/licences/<id>.md`. The record must accurately identify the grantor, date, scope and any limits. Do not invent permission.
2. Add a `LicenceRecord` to `src/characters/licences.ts` only when supported by that document.
3. Add the character definition and approved art/audio through the relevant pipeline.
4. Register the character in `src/characters/index.ts` and `tools/bake/roster.ts`.
5. Run unit tests, typecheck, production build and browser tests. Confirm the character appears as playable only after its assets and definition validate.
