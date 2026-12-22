# Issue: character sequences are defined but never executed

**Status:** open, separate from Milestone 3.1. Not fixed in this milestone.

## What
`SequenceDef` steps (timed `cue`, `hit`, `sfx`, `shake` steps) are declared in the character data but no
runtime code runs them. A search of `src/` finds the type and the data only.

| Character | Sequences defined (`src/characters/*/moves.ts`) |
|-----------|--------------------------------------------------|
| Tenka     | `throw`, `starmine`, `finale`                    |
| Sumi      | `throw`, `principles`, `unwritten`               |

## Why it matters
Tenka's `starmine` and `finale` contain staged hits and effects that are currently not played. Making them run
would change Tenka's combat behaviour (extra hits, timing, and damage), so it was deliberately left out of
Milestone 3.1. The decision was to keep existing Tenka and Sumi behaviour unchanged.

## Groundwork completed

The character validator now checks sequence IDs, positive lengths, chronological step ordering, timestamp bounds, move durations, and basic hit-presentation data. Existing Tenka and Sumi timelines are covered by `tests/sequences.test.ts`.

This is validation only. It does not execute any sequence, apply the sequence's staged damage, or change the existing moves.

## What is needed to close it
1. A sequence runner that executes `SeqOp` steps on the simulation clock, so it stays deterministic.
2. Decision per sequence: whether its hits are real combat (needs balance review) or presentation only.
3. Tests that a sequence step fires on its tick and that combat numbers match the chosen decision.

## Not in scope here
The aftermath and cinematic camera (Milestone 3.1 Stage 1) react only to the events the current moves already
emit. They do not depend on sequence steps.
