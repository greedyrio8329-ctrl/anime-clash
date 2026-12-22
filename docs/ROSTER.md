# Roster status

ANIME CLASH plans twelve fighters in five franchise batches plus two original fighters. This page is the
source of truth for what is playable. The code is `src/characters/plan.ts` (plan) and `src/characters/index.ts`
(playable roster). `tests/roster.test.ts` keeps them consistent.

## Status

| Slot | Fighter | Franchise | Rights | Batch | Status |
|------|---------|-----------|--------|-------|--------|
| 1 | Tenka Tamaya | Original | original | — | **Playable** (original) |
| 2 | Sumi Hayasaka | Original | original | — | **Playable** (original) |
| 3 | Goku | Dragon Ball | unlicensed | 1 | Blocked: no licence |
| 4 | Vegeta | Dragon Ball | unlicensed | 1 | Blocked: no licence |
| 5 | Monkey D. Garp | One Piece | unlicensed | 2 | Blocked: no licence |
| 6 | Edward Newgate (Whitebeard) | One Piece | unlicensed | 2 | Blocked: no licence |
| 7 | Naruto Uzumaki | Naruto | unlicensed | 3 | Blocked: no licence |
| 8 | Sasuke Uchiha | Naruto | unlicensed | 3 | Blocked: no licence |
| 9 | Gojo Satoru | Jujutsu Kaisen | unlicensed | 4 | Blocked: no licence |
| 10 | Ryomen Sukuna | Jujutsu Kaisen | unlicensed | 4 | Blocked: no licence |
| 11 | Gon Freecss | Hunter × Hunter | unlicensed | 5 | Blocked: no licence |
| 12 | Isaac Netero | Hunter × Hunter | unlicensed | 5 | Blocked: no licence |

**Playable: 2 of 12** (Tenka Tamaya and Sumi Hayasaka, both original).

"Blocked" means the repository holds no licence or written permission for the character, so it is not built.
A blocked fighter is shown on the select screen as a locked slot and cannot be chosen.

## Why the franchise batches are blocked

The project's rule is that it contains only original art, animation, sound and character designs. The
franchise characters belong to their rights holders. Building them would need:

- permission to use the character design, names, and any signature moves,
- authorised art and animation (no sprites or frames ripped from any series),
- authorised sound and voice, or original replacements made for this project.

None of this is in the repository. Placeholder fighters are not used as stand-ins for these characters.

## Batches

Each batch is finished and tested before the next one starts. A batch is only complete when both of its
fighters meet the full checklist in `docs/ARCHITECTURE.md` (own movement, animations, moves, combos, specials,
ultimate, hit reactions, CPU behaviour, effects, sound), and the tests in `tests/` pass for them.

| Batch | Fighters | Status |
|-------|----------|--------|
| 1 | Goku, Vegeta | Blocked (licence) |
| 2 | Monkey D. Garp, Edward Newgate | Blocked (licence) |
| 3 | Naruto Uzumaki, Sasuke Uchiha | Blocked (licence) |
| 4 | Gojo Satoru, Ryomen Sukuna | Blocked (licence) |
| 5 | Gon Freecss, Isaac Netero | Blocked (licence) |

## Adding a licensed fighter

1. Write the licence or permission as `docs/licences/<id>.md`. It names the rights holder, the date, and what
   is covered (names, art, animation, audio, moves). Do not write a permission that has not been granted.
2. Add a `LicenceRecord` to `src/characters/licences.ts` that points at that document.
3. Add the fighter's definition folder under `src/characters/<id>/`, its art through the bake pipeline or a
   user-supplied atlas, and one line in `src/characters/index.ts`.
4. Set `source` to the franchise and `original: false`. The licence test will fail until step 2 is done.
5. Run `npm test`, `npm run typecheck`, `npm run build` and the browser checks.

The fighter appears as playable only when its art loads and its definition validates. If either fails, it
stays locked with the reason shown.
