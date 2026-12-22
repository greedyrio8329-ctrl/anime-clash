# ANIME CLASH

A browser-based 2D pixel-art team fighting game built with Phaser 3, TypeScript and Vite. The current branch supports playable 1v1 matches and team battles up to 6v6.

All **playable** fighters, character art, animation data and synthesised sound in this repository are original to the project. The character-select screen also displays ten locked franchise-character plan entries; those entries are metadata only and have no playable definitions or franchise art, animation, voice or music.

## Current roster

Four original fighters are playable:

- **Tenka Tamaya** — close-range pressure and fuse setup.
- **Sumi Hayasaka** — long reach and ink-pool stage control.
- **Ondine Marr** — pull and spacing control through her TIDE mechanic.
- **Oren Pell** — durable heavy fighter with GRAIN, timed super armour and stagger payoff.

The selection plan currently contains **14 entries: 4 playable originals and 10 locked franchise slots**. The ten planned franchise characters are listed in `docs/ROSTER.md`; they are not playable in this branch.

## Features

- Character selection with portraits, previews, stats, style descriptions, Player 1 selection, CPU selection and Random CPU.
- Data-driven fighter definitions, move data, hit reactions, sound slots, CPU preferences and validation.
- Flexible teams from 1v1 through 6v6, including uneven team sizes, CPU teammates/opponents and player fighter switching.
- Frame-data combat with startup, active and recovery windows, hitboxes, cancels, guard, throws, projectiles, zones, armour, invulnerability, pull forces and character-specific gauge payoffs.
- Hit-stop, screen shake, cinematic camera beats, layered impact effects and timed battlefield aftermath with effect budgets and cleanup.
- Deterministic simulation separated from Phaser rendering, audio and UI.
- Procedural offline character and stage asset baking.

## Stack

- **Phaser 3.90** for the game shell, WebGL with Canvas fallback, scenes and input.
- **TypeScript** (strict) and **Vite** for development and production builds.
- **Web Audio** for synthesised sound effects.
- **Vitest** for unit tests and **Playwright** (`playwright-core`) for browser tests.
- Offline asset baker (`tools/bake`) that writes pixel-art atlases to `public/generated/`.

## Requirements

- Node.js 22 or later (CI uses 22).
- A browser with WebGL or Canvas support. Desktop Chrome, Edge, Firefox or Safari.

## Install

```sh
npm ci
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Bakes assets, then starts the Vite development server on port 5173. |
| `npm run assets` | Bakes pixel-art atlases into `public/generated/` (gitignored). |
| `npm run typecheck` | Runs `tsc --noEmit`. |
| `npm test` | Bakes assets, then runs all Vitest unit tests. |
| `npm run build` | Bakes assets, typechecks, then builds `dist/`. |
| `npm run preview` | Serves `dist/` locally on port 4173. |
| `npm run test:e2e` | Basic browser smoke test. |
| `npm run test:e2e:team` | Browser test for 6v6 creation, fighter switching and simulation. |
| `npm run test:e2e:roster` | Browser test for playable and locked character-select entries. |
| `npm run test:e2e:layout` | Responsive 1v1/6v6 HUD and battlefield layout checks. |
| `npm run test:e2e:aftermath` | Browser test for effect budgets and a controlled ultimate fixture. |
| `npm run test:e2e:perf` | Captures 1v1, 3v3 and 6v6 browser metrics. CI uses software rendering; this is diagnostic, not real-GPU FPS. |
| `npm run bench` | Runs the simulation benchmark. |

### Browser tests

Build and serve the production bundle first:

```sh
npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

In another terminal, run the desired test with:

```sh
SMOKE_URL=http://127.0.0.1:4173/ npm run test:e2e
SMOKE_URL=http://127.0.0.1:4173/ npm run test:e2e:team
SMOKE_URL=http://127.0.0.1:4173/ npm run test:e2e:roster
SMOKE_URL=http://127.0.0.1:4173/ npm run test:e2e:aftermath
SMOKE_URL=http://127.0.0.1:4173/ PERF_SECONDS=12 npm run test:e2e:perf
```

Set `CHROME_PATH` to use a specific Chromium executable. Screenshots are written to `tests/e2e/output/` (gitignored). The aftermath test also accepts `AFTERMATH_SECONDS` and `ULTIMATE_SECONDS` to control its run durations.

## Controls

Player 1 on the keyboard:

| Key | Action |
|---|---|
| Left / Right | Move |
| Up | Jump |
| Down | Guard |
| W / S | Step toward or away from the camera (depth) |
| Z | Light attack |
| X | Heavy attack |
| C | Special |
| V | Throw |
| D | Super / ultimate when the required meter is available |
| E | Switch the active team fighter |
| H | Show or hide the in-match keys panel |

Character select: arrow keys move the cursor, Enter or Space confirms, Esc goes back. Mouse click also works on the select screen. During a match, Esc returns to character select.

## Current limitations

- Four original fighters are playable. The ten planned franchise-character entries remain locked and have no playable character definitions or franchise assets in this repository.
- The game has no online multiplayer, save data, settings screen, music, recorded voices or gamepad support.
- Not every move-sequence definition is wired to a cinematic sequence runner; see `docs/issues/unused-sequences.md`.
- Character and stage art is generated by the procedural baker; the Aseprite importer is not implemented.
- 6v6 layout and simulation tests exist, but real-hardware GPU performance has not been measured. Headless software-rendering FPS must not be treated as a real-device performance result.
- CPU difficulty and team balance still need playtesting.

## Project structure

```
src/
  sim/          deterministic combat and team simulation
  characters/   fighter definitions, move data, roster plan and validation
  anim/         atlas and clip playback
  fx/           effect catalogue, director, camera and aftermath
  audio/        synthesised sound effects
  input/        keyboard and input sources, mapped to button bits
  render/       pixel texture, atlas upload and aftermath rendering
  shared/       palette, atlas types and maths
  ui/           HUD
  game/         Phaser scenes, character select screen and entry point
tools/bake/     offline procedural character and stage asset baker
tests/          Vitest tests, browser suites, architecture rules and benchmarks
docs/           architecture, roster, concepts, licences and issue notes
```

The architecture tests (`tests/architecture.test.ts`) enforce allowed imports between folders. See `docs/ARCHITECTURE.md` and `docs/ROSTER.md`.

## Deployment workflow

- Hosting: Vercel, project `anime-clash`, linked to this GitHub repository. Build command `npm run build`, output directory `dist`, install command `npm ci` (see `vercel.json`).
- Production branch: `main`. Production changes only through an explicitly approved promotion.
- Preview deployments are branch builds and may be protected by Vercel Deployment Protection.
- CI: `.github/workflows/ci.yml` runs typecheck, unit tests, production build and the configured browser regression checks on pushes and pull requests.
- The game has no API keys or secrets. Do not add secrets to client-side code.

See `docs/ARCHITECTURE.md` for architecture and development status.
