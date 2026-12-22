# Original roster, batch A: concepts for review

Status: **approved and implemented in the development branch.** This document preserves the original concept brief; the live definitions, moves and procedural art are under `src/characters/ondine/`, `src/characters/oren/` and `tools/bake/characters/`. Batch A was implemented in commit `2b4ff3a` and is registered in the playable roster.

Rule for every fighter in this roster: an original name, personality, silhouette, colour scheme, move set and
sound. No copies of any planned franchise character, no copyrighted designs, signature moves, likenesses, voices or
music. Each one has to stand apart from Tenka Tamaya (close pressure, fuses) and Sumi Hayasaka (reach, ink pools).

---

## A1 · Ondine Marr, the Undertow

**Concept.** A ferry pilot from a tidal town. She fights with a long boathook and a rope she spins and throws. Her
identity is pulling: she drags the opponent into her range instead of chasing them.

**Silhouette and colours.** Tall and narrow. Oilskin coat in deep teal, a brass hook at the belt, a
wide-brimmed sou'wester. Accent: foam white. Colours must not overlap Tenka's teal-and-gold.

**Movement.** Fast on the ground, low jump, quick landings with a single bounce. A dash that slides and leaves a
wake of water-like spray particles.

**Normal attacks.**
- Light: a hook jab (short, fast).
- Heavy: an overhead boathook sweep with a long recovery.
- Throw: a hauling throw that pulls the opponent across the stage to her side.

**Specials.**
- Back + Special, *Undertow*: a hooked pull. Brings the opponent toward her over a short distance.
- Forward + Special, *Line Cast*: throws the rope forward. Hits once at range and leaves a short rope zone that
  slows a grounded opponent.

**Ultimate, *Tidal Haul*.** Cast, then a wave of pull. Drags every opponent in a wide area into a single
point in front of her, then one big upward strike. Its aftermath is a wet ground scorch that fades over time.

**Mechanic: TIDE.** Landed hits fill the tide gauge. At full tide her specials stop costing the Undertow pull and
become stronger; below full she is more defensive. Visible as a rising water line on the bar.

**Hit reactions.** Light or pulled opponents slide rather than fall. A launch arcs lower than most fighters.

**CPU.** Patient at mid range. Prefers Undertow when the opponent is just outside reach, then combos. Rarely
jumps. Fights for the pull, not the damage.

**Effects and aftermath.** Water spray for pulls, a rope arc for the cast, a wet crater and ripples for the
ultimate, then the aftermath system's dust and debris.

**Sound.** Rope creak, a wet splash, a hook bite. Distinct from Tenka's firework and Sumi's brush sounds.

**Engine needs.** A pull force on a hitbox. The simulation has push and launch but not a pull toward the attacker.
This is a new combat feature and needs its own tests. It does not change existing fighters.

---

## A2 · Oren Pell, the Quarrymason

**Concept.** A stone-carver turned brawler. He fights slowly and deliberately, with a hammer and a chisel
bracer. He is the anchor of any team: he takes hits, stays standing, and breaks the ground.

**Silhouette and colours.** Broad and low. Leather apron over a grey work shirt, sleeves rolled, bare forearms
with stone dust. Colours: slate grey, ochre, and rust. Nothing close to the existing cyan or pink.

**Movement.** Slow walk, a heavy run that builds up over several frames. Jumps are short. Landings shake the
ground and count as a small aftermath event.

**Normal attacks.**
- Light: a short hammer chop with a fast recovery.
- Heavy: a two-hit chisel-and-hammer string. The second hit has more knockback.
- Throw: a bear-hug slam. Takes longer to start but does heavy damage.

**Specials.**
- Back + Special, *Stone Stance*: Oren plants his feet and gains super armour (hits do not stagger him) for a
  short time. Armour is not invulnerability: he still takes damage.
- Forward + Special, *Splitter*: drives the hammer into the floor and sends a line of rising stone forward. Each
  rise is a hit. Leaves cracks in the floor.

**Ultimate, *Fault Line*.** Slams both hands down. A crack opens across the stage under the opponent and
erupts in sequence. Uses the aftermath system at its largest: a deep crack, a crater, several shockwaves.

**Mechanic: GRAIN.** Blocking and taking hits fill the grain gauge. At full grain his next heavy becomes a
guaranteed stagger, but only if it lands. Shown as a stone meter that cracks as it fills.

**Hit reactions.** Heavy but short: he is hard to launch. Launches on him are rare and fly lower and shorter
than other fighters'.

**CPU.** Walks in, guards often, and waits for an opening. Uses Stone Stance when a big attack is coming. Plays
the long game and uses GRAIN.

**Effects and aftermath.** Stone chips and dust on each landing and each chop. Splitter leaves cracks and rising
debris. Fault Line is the strongest environmental effect in the roster, so it must be tuned for the 6v6 budget.

**Sound.** Hammer strike on stone, grinding, rock cracking. Heavier and lower than the other sounds.

**Engine needs.** Existing armour and invulnerability flags are used for Stone Stance. Splitter needs a moving
hitbox that travels along the floor. This is a new hit shape, but it reuses the existing hit model.

---

## What is needed to build each fighter

Per fighter, the same checklist as the existing two: a model and clip set for the baker (idle, walk, run, jump,
landing, every attack, hit reactions, specials, ultimate), move data with hitboxes and frame timing, sound slots,
CPU behaviour, effects, unit tests (move data, validation, CPU), and browser checks (select, fight, 1v1 and 6v6).

Each batch is only complete when both fighters pass that checklist. Nothing is marked playable before then.

## Implementation note

The implemented Ondine palette uses midnight blue, sea-glass blue, ivory and silver to distinguish it from Tenka's teal-and-gold. TIDE and GRAIN are implemented as character-specific gauge payoffs. TIDE enables a stronger pull/surge at full gauge; GRAIN empowers a landed heavy with increased stagger. Oren's Stone Stance uses timed super armour and does not grant invulnerability.

The final implementation and test coverage, rather than this concept text alone, determine playable status.
