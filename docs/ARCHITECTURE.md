# ANIME CLASH - Architecture

This is the design the prototype is built on. Each section says what was chosen, why, and which part of
the code owns it. The rules marked **enforced** have an automated test behind them.

1. [Technology stack](#1-technology-stack)
2. [Project architecture](#2-project-architecture)
3. [Combat system](#3-combat-system)
4. [Animation system](#4-animation-system)
5. [Audio and visual effects](#5-audio-and-visual-effects)
6. [Performance strategy for 12 fighters](#6-performance-strategy-for-12-fighters)
7. [Roadmap](#7-roadmap)
8. [Characters and licensing](#8-characters-and-licensing)

---

## 1. Technology stack

**Browser game: TypeScript + Phaser 3.90 (WebGL with Canvas fallback) + Web Audio, built with Vite and tested with Vitest and Playwright.**

| Need | Choice | Why |
|---|---|---|
| Rendering | Phaser 3 | Mature 2D WebGL renderer with a Canvas fallback, sprite and texture management, scenes, input and an MIT licence. Fighters are pixel-art frames, so a 2D renderer fits. Depth is handled in the simulation (Z) and in draw order, not with a 3D scene. |
| Combat, AI, animation logic | Our own TypeScript, no engine | Fighting games run on frame data. A general physics engine gets in the way of exact, repeatable results. |
| Audio | Web Audio API | Sample-accurate, runs off the main thread, no library needed. |
| Build | Vite | Instant reload in development, plain static files in production. Hosts anywhere. |
| Tests | Vitest + a real-browser smoke test | The combat core runs in Node, so rules are tested in milliseconds without a screen. |

### What was considered

| Option | Verdict |
|---|---|
| **Phaser 3** | **Chosen.** Stable, MIT, WebGL with Canvas fallback, works in current Chrome, Edge, Firefox and Safari. |
| three.js | Tried first and removed. A 3D scene added camera and lighting work with no gameplay benefit, since the shipped fighters are 2D pixel frames. |
| PixiJS 8 | Strong 2D renderer, but no scene, input or asset-loader framework, so more glue to write. |
| Babylon.js | Would work. It is a full engine and we would use a small slice of it. |
| Unity / Godot web export | Strong editors, but the player downloads a whole engine before the first frame, and the combat core could not be tested as plain code. Worth revisiting only if consoles become the main target. |

If a desktop release is wanted later, the same build can be wrapped (Electron, Tauri or Steam's web runtime).

---

## 2. Project architecture

One rule shapes everything: **the fight is a pure simulation, and everything you see or hear is a view of it.**

```mermaid
flowchart LR
  subgraph Decide
    P[Keyboard / gamepad] --> I
    AI[CPU brain] --> I[Button bits per fighter]
  end
  I --> SIM[Simulation<br/>60 ticks per second]
  CH[Character data] --> SIM
  SIM -- state --> R[Renderer + animation]
  SIM -- events --> FX[Effects]
  SIM -- events --> AU[Audio]
  SIM -- state --> UI[HUD]
```

- The simulation takes button presses and returns state plus a list of events ("this hit landed here").
- It never calls the renderer, audio or UI, so those can be replaced or switched off without touching combat.
- A CPU fighter is only another source of button presses. It cannot do anything a player cannot.

### Folders and allowed dependencies (**enforced** by `tests/architecture.test.ts`)

`src/game` (wiring) and `src/ai`-style CPU code currently live in `src/sim/cpu.ts`, so the CPU is part of the simulation, not a separate `src/ai` folder yet.

| Folder | Job | May import |
|---|---|---|
| `src/shared` | Palette, small maths | nothing |
| `src/sim` | Deterministic combat core | `shared` |
| `src/characters` | One folder per fighter: stats, moves, unique mechanic | `sim`, `shared` |
| `src/ai` | CPU decisions | `sim`, `shared` |
| `src/anim` | Sprite atlases and clip playback | `shared` |
| `src/render` | Pixel texture and atlas upload, palette rendering | `anim`, `shared` |
| `src/fx` | Effect library and particles | `render`, `anim`, `shared` |
| `src/audio` | Synthesised sound bank, mixer, music | `shared` |
| `src/input` | Keyboard and gamepad to button bits | `sim` (button names only) |
| `src/ui` | HUD and menus | `shared` |
| `src/game` | Wires the above together: loop, match flow, settings | everything |
| `tools/bake` | Offline: renders animation frames to atlases | `shared`, character frame data |

### Adding a fighter

1. `src/characters/<id>/` - stats, move data, command list, unique mechanic, CPU preferences.
2. `tools/bake/characters/<id>.*` - body, materials and clips, **or** frames imported from Aseprite.
3. Add one line to each roster.

No engine, renderer, audio or UI file changes.

---

## 3. Combat system

**Owner:** `src/sim`. One tick is 1/60 s and one unit is one sprite pixel.

### World

- X runs along the stage, Y is height, Z is depth. Attacks have width in all three, so stepping in depth is a real way to avoid a straight attack.
- Any number of fighters on two teams. Every rule loops over "all fighters" and "opponents of this team"; nothing assumes two.

### Tick order

1. Read inputs into each fighter's buffer.
2. Advance cinematic sequences.
3. Advance each fighter: state, movement, current move.
4. Advance projectiles and ground zones.
5. Push bodies apart, apply stage bounds.
6. **Collect every contact first, then resolve them together.** Neither side gets an advantage from being processed first, and simultaneous hits become trades or clashes.
7. Round rules, then return the events.

### Moves are data

A move lists its length, hit windows, cancel routes, movement, invulnerability, armour, cost and cues. The code that plays moves knows nothing about specific characters. Unique mechanics are small named hooks a character supplies, called from a move's timeline.

### What makes it feel responsive

- **Input buffer:** a press is remembered for 8 ticks, so slightly early inputs still come out.
- **Cancels:** light into heavy into special into super, on contact.
- **Hit-stop:** both fighters freeze on impact, longer for heavier hits. Buffered inputs wait through it.
- **Step-in and depth tracking:** close attacks slide the last few pixels toward the target.

### Rules that keep it fair

| Rule | Purpose |
|---|---|
| Damage scaling and hit-stun decay | Long combos stay possible but never infinite |
| Rising gravity on juggled opponents | Air combos end naturally |
| Guard gauge | Blocking forever breaks |
| Parry | Guard just before impact: no damage, and you act first |
| Throws beat guard; throw escape | Rock-paper-scissors between strike, guard and throw |
| Clashes | Two heavy attacks meeting cancel out |
| Breakfall | Guard on landing to recover quickly |

### Determinism

No random numbers, no clock and no trigonometry in combat rules, and the state is plain data. The same inputs always give the same fight (**enforced**). That gives us replays, exact tests, and a path to rollback netcode, because state can be saved and re-run.

---

## 4. Animation system

**Owner:** `tools/bake` offline, `src/anim` at runtime.

### Frames are rendered, not tweened

Each fighter is a posed 3D figure rendered **ahead of time** into low-resolution pixel frames, the approach some of the best-known pixel fighters were built on. Every frame has its own drawing: limbs overlap correctly, faces change, and hair, cloth and ropes are physically simulated between frames.

```
poses + timing  ->  IK skeleton  ->  hair/cloth simulation  ->  pixel rasteriser  ->  atlas + metadata
```

- **Timing is authored per frame.** Contact frames hold, smears last one or two ticks.
- **An attack clip always has exactly the length of its move.** The clip reads the frame data, so they cannot drift apart.
- **Art and hitboxes are checked against each other** (**enforced**): during each hit window, the fist, foot or weapon tip in the drawing must be inside the hitbox.

### What a frame stores

Every pixel holds a palette index and a surface direction instead of a colour. That makes three things cheap:

- **Lighting:** explosions and lanterns relight sprites in real time, always landing on hand-picked ramp colours.
- **Recolours:** alternate costumes and team colours are only a new palette.
- **Attachment points:** each frame records where hands, feet and weapon tips are, so effects start in the right place.

### At runtime

The simulation says "fighter 3 is on tick 14 of clip `BH`". The animator looks up which drawing that is. It keeps no state, so hit-stop, slow motion and replays need no special handling.

### Hand-drawn or licensed art

The atlas format (`src/shared/atlas.ts`) is the import contract. An Aseprite importer is planned but **not written yet**; until it exists, hand-drawn or licensed art has to be converted into that format by other means.

---

## 5. Audio and visual effects

Both are **listeners**. The simulation emits an id such as `burst.gold` or `swing.heavy`; each system looks it up in its own library. A test fails if any move refers to an effect or sound that does not exist (**enforced**).

### Visual effects - `src/fx`, `src/render`

| Layer | How |
|---|---|
| Sprite effects | Frame-animated bursts, slashes, smoke, ink, rendered by the same baker |
| Particles | One GPU buffer. The CPU writes a particle once when it is born and the graphics card moves it from then on |
| Lighting | Up to 8 moving lights reach fighters, props and floor |
| Camera | A director frames the fight and takes named shots during supers |
| Post-processing | Bloom, impact frames, colour grade, vignette, letterbox |
| Accessibility | Screen shake and flash strength are player settings |

### Audio - `src/audio`

- Every sound is synthesised in code from layers (transient, body, crack, tail) and rendered to memory at load, so playing one is as cheap as playing a file. Nothing is sampled from any existing work.
- Several variations per impact, so repeated hits do not sound mechanical.
- Buses for effects, music and interface, a limiter on the master, music ducking on big hits, and stereo position from where it happens on screen.
- A cap on simultaneous voices keeps 12 fighters readable instead of noisy.
- Any id can be overridden with an audio file, for licensed or recorded sound.

---

## 6. Performance strategy for 12 fighters

**Target:** 60 fps at 1080p on integrated graphics with 12 fighters on screen.

| Cost | Strategy |
|---|---|
| Combat | Fixed 60 Hz step. Hit checks only run for fighters whose attack is active, and reject on distance first |
| CPU fighters | Think every few ticks, staggered so they never all think on the same one |
| Drawing fighters | One textured quad each, plus shadow and reflection: about 36 draw calls for 12 |
| Texture memory | 2 bytes per pixel instead of 4. Fighters sharing a character share an atlas, whatever their colours |
| Particles | Fixed-size GPU buffer in a couple of draw calls, no per-frame CPU work |
| Loading | Atlases are compressed binary, unpacked by the browser. Only the fighters in the match are loaded |
| Garbage collection | Per-tick work reuses objects; events are the only regular allocation |
| Slow machines | Render resolution scales down automatically when frames run long. The simulation never slows |

Rendering and simulation rates are independent: a 144 Hz display gets interpolated motion, and a slow one drops frames instead of slowing the fight.

**Status:** the simulation and battle scene now support up to twelve simultaneous fighters in 6v6. Unit/simulation coverage and a browser team test exercise the twelve-fighter setup, switching and continued simulation. Do not treat the software-rendered/headless browser FPS as real-device performance: a GPU-backed benchmark on target hardware is still required before claiming the 60 fps target.

---

## 7. Roadmap

| Phase | Contents | Done when |
|---|---|---|
| **1. Prototype** | Playable 1v1, CPU opponent, character selection, four original fighters, move data, supers/ultimates and synthesised SFX | A complete 1v1 loop works and regressions are caught by tests |
| **2. Combat depth** | Further tuning from play sessions, combo trials, replays, control remapping, touch/controller support, CPU difficulty and balance | Fighters are distinct and matchups are reasonably balanced |
| **3. Teams (core implemented)** | Team simulation and battle presentation from 1v1 through 6v6, player switching, CPU teammates/opponents and per-fighter health | All team sizes remain stable, readable and performant on target hardware |
| **4. Content** | More original fighters and stages; authorised integrations only where appropriate rights and assets exist; story or arcade mode | A complete single-player game |
| **5. Online** | Rollback netcode, matchmaking, spectating, ranked | Playable across typical home connections |
| **6. Release** | Balance, accessibility, localisation, packaging and release checks | Explicitly approved release |

### What already supports 6v6, and what still needs work

**Implemented:** the simulation accepts teams up to six per side; the fight scene, HUD and team controller handle multiple fighters; player switching and CPU team behaviour are present. `tests/team.test.ts` exercises team setup, switching, knockouts, victory rules, CPU focus/assists, spacing and determinism. `tests/e2e/team.ts` provides a browser-level 6v6 check.

**Still needs validation and polish:** CPU difficulty and team balance, crowd-camera tuning, dense-effect readability, accessibility and real-hardware GPU performance. A passing headless/SwiftShader run proves the test scenario works in that environment, not a 60 fps hardware target.

---

## 8. Characters and licensing

The long-term concept includes ten named franchise-character entries, but they are currently plan metadata only and are not in the playable roster. This branch's four playable fighters—Tenka Tamaya, Sumi Hayasaka, Ondine Marr and Oren Pell—are original characters with project-specific designs, moves, animation and synthesised sound.

The current plan has 14 entries (4 playable originals and 10 locked franchise slots); see `docs/ROSTER.md` and `src/characters/plan.ts`. The `LICENCES` list is empty. Do not confuse a planned/locked select-screen entry with an implemented fighter.

## Current implementation status

Verified on the development branch as of commit `204edc8` (the documentation updates that follow this commit require their own CI run):

- **Engine:** Phaser 3, TypeScript and Vite; WebGL with Canvas fallback.
- **Playable roster:** four original fighters—Tenka Tamaya, Sumi Hayasaka, Ondine Marr and Oren Pell. Each has a definition, move data, reactions, SFX slots, CPU preferences and baked procedural character art.
- **Character selection:** portraits, previews, stats, style descriptions, Player 1 pick, CPU pick and Random. Ten franchise names are visible only as locked plan entries; they are not playable.
- **Combat:** frame-data moves, hit windows, cancels, guard, throws, projectiles, zones, pull force, timed armour, gauge payoffs, hit reactions and round/match rules.
- **Teams:** simulation and presentation support 1v1 through 6v6, with up to twelve simultaneous fighters, team CPU behaviour and active-fighter switching.
- **Visual/audio presentation:** pixel atlases, synthesised sound, hit-stop, shake, camera effects and timed battlefield aftermath with effect budgets and cleanup.
- **Testing at commit `204edc8`:** GitHub Actions reported 154 Vitest tests passing across 11 files, typecheck and production build passing, and the basic browser smoke suite passing. Team and roster browser scripts exist; CI coverage is being expanded to run them. This result predates the documentation/CI edits in this follow-up.
- **Known verification gaps:** no real-hardware GPU benchmark; the preview is protected by Vercel and has not been browser-tested here. CPU team balance and crowded 6v6 readability still need real playtesting. Some legacy character sequence data is not dispatched by the runtime; see `docs/issues/unused-sequences.md`.

The current code status is authoritative; older prototype-phase descriptions elsewhere in this document should not be used as a statement of current implementation.
