/**
 * Contracts for the combat simulation.
 *
 * Everything in `src/sim` is deterministic and free of DOM, audio and rendering. One tick is 1/60 s and
 * one unit is one sprite pixel. X runs along the stage, Y is height, Z is depth (+Z is nearer the camera).
 */
import type { World } from './world.ts';

export const TPS = 60;

export const Btn = {
  LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8,
  LIGHT: 16, HEAVY: 32, SPECIAL: 64, JUMP: 128, GUARD: 256, DASH: 512, THROW: 1024, SUPER: 2048,
  /** Hands control to the next living teammate. */
  SWITCH: 4096,
} as const;
export type InputFrame = number;

export type Strength = 'light' | 'medium' | 'heavy' | 'massive';

/** Box relative to the owner: x is forward of the body, y above the feet. All sizes are full extents. */
export interface Box {
  x: number; y: number; w: number; h: number; d: number;
}

export interface HitDef {
  dmg: number;
  strength: Strength;
  /** Victim stun on hit / on block, and freeze applied to both sides. */
  stun: number;
  block: number;
  stop: number;
  /** Ground knockback speed. */
  push: number;
  /** Sends the victim airborne. */
  launch?: readonly [vx: number, vy: number];
  /** Used instead of `launch` when the victim is already airborne. */
  air?: readonly [vx: number, vy: number];
  /**
   * Draws a grounded victim toward the attacker instead of knocking it back. The victim stops `stop` units from
   * the attacker and is kept apart from others by the body separation rule. Used for pulls. Airborne victims
   * are not pulled.
   */
  pull?: { speed: number; stop: number };
  /** Slams an airborne victim down so it bounces. */
  spike?: boolean;
  wallBounce?: boolean;
  /** Guard gauge damage. */
  guard: number;
  /** Fraction of damage that leaks through guard. */
  chip?: number;
  meter: number;
  react?: 'high' | 'low' | 'heavy';
  /** Look and sound of the impact. */
  fx: string;
  /** Unique-mechanic payload, read by the attacker's hooks. */
  tag?: string;
}

export interface HitWindow {
  from: number;
  to: number;
  box: Box;
  hit: HitDef;
  /** Socket that visibly makes contact; validated against the art and used to place sparks. */
  strike: string;
}

export interface CancelRule {
  from: number;
  to: number;
  on: 'hit' | 'contact' | 'always';
  /** Move ids, or '#special', '#super', '#jump', '#dash', '#chase'. */
  into: readonly string[];
}

export interface MotionKey {
  at: number;
  vx?: number;
  vy?: number;
  vz?: number;
  /** Friction multiplier from this tick on. */
  drag?: number;
  /** Gravity multiplier from this tick on (air moves). */
  grav?: number;
}

export type Cue =
  | { at: number; do: 'fx'; id: string; socket?: string; x?: number; y?: number }
  | { at: number; do: 'sfx'; id: string }
  | { at: number; do: 'shake'; power: number }
  | { at: number; do: 'shot'; id: string }
  | { at: number; do: 'hook'; id: string }
  | { at: number; do: 'spawn'; id: string; x: number; y: number };

export interface MoveDef {
  id: string;
  name: string;
  kind: 'light' | 'heavy' | 'special' | 'throw' | 'super' | 'ultimate';
  clip: string;
  total: number;
  air?: boolean;
  hits?: readonly HitWindow[];
  cancel?: readonly CancelRule[];
  motion?: readonly MotionKey[];
  /** Closes distance during startup: speed, stop distance, reach. */
  step?: { from: number; to: number; speed: number; stop: number; reach: number };
  /** Depth alignment speed during startup. */
  trackZ?: number;
  /** Fully invulnerable window. */
  inv?: readonly [number, number];
  /** Absorbs this many hits during the window. */
  armor?: readonly [from: number, to: number, hits: number];
  cost?: number;
  cues?: readonly Cue[];
  /** Air moves: recovery when landing early, and whether falling ends the move. */
  landing?: { clip: string; ticks: number; hold?: boolean };
  /** Grab range for throws. */
  grab?: { at: number; range: number; depth: number; success: string };
  /** On hit, start this cinematic sequence. */
  sequence?: string;
  /** Freeze the world on activation (super flash). */
  flash?: number;
  /** Clashes with other clashable attacks. */
  clash?: boolean;
}

export interface ProjectileDef {
  id: string;
  sprite: string;
  vx: number;
  vy: number;
  grav: number;
  life: number;
  box: Box;
  hit: HitDef;
  /** Follows the target's depth. */
  trackZ?: number;
  /** Bursts into an area hit on contact, ground or timeout. */
  blast?: { box: Box; fx: string };
  /** Leaves a zone where it ends. */
  leaves?: string;
  /** Trail effect emitted while flying. */
  trail?: string;
}

export interface ZoneDef {
  id: string;
  radius: number;
  life: number;
  max: number;
  /** Speed multiplier for opponents standing inside. */
  slow: number;
}

export type Who = 'a' | 'v';
/** One instruction in a cinematic attack. Positions are relative to where the sequence began, facing the victim. */
export type SeqOp =
  | { at: number; do: 'anim'; who: Who; clip: string; fit?: number }
  | { at: number; do: 'move'; who: Who; x: number; y: number; z?: number; over?: number; ease?: 'lin' | 'out' | 'in' }
  | { at: number; do: 'turn'; who: Who; dir: 1 | -1 }
  | { at: number; do: 'show'; who: Who; on: boolean }
  | { at: number; do: 'hit'; dmg: number; strength: Strength; fx: string; stop?: number }
  | { at: number; do: 'hook'; id: string }
  | { at: number; do: 'cue'; id: string; who?: Who; x?: number; y?: number }
  | { at: number; do: 'sfx'; id: string }
  | { at: number; do: 'shake'; power: number }
  | { at: number; do: 'shot'; id: string }
  | { at: number; do: 'end'; launch: readonly [number, number] };

export interface SequenceDef {
  id: string;
  len: number;
  steps: readonly SeqOp[];
}

export interface CharacterStats {
  hp: number;
  walk: number;
  back: number;
  walkZ: number;
  run: number;
  runZ: number;
  dash: number;
  jump: number;
  jumpX: number;
  gravity: number;
  /** Launch resistance: divides launch speed. */
  weight: number;
  width: number;
  height: number;
}

export type Dir = 'any' | 'neutral' | 'fwd' | 'back';
export interface Command {
  btn: 'LIGHT' | 'HEAVY' | 'SPECIAL' | 'THROW' | 'SUPER';
  dir: Dir;
  air: boolean;
  move: string;
  /** Needs a full gauge (ultimates). */
  full?: boolean;
}

/** Tuning the CPU reads. It presses buttons; it has no other powers. */
export interface AiProfile {
  /** Distance it prefers to fight from. */
  range: number;
  /**
   * Whether this fighter's unique mechanic is ready to pay off (for example: the opponent has fuses, or
   * this fighter has ink pools on the floor). Options with `when: 'marks'` need it to be true.
   */
  marks?: (w: World, side: 0 | 1) => boolean;
  /** 0 = patient, 1 = relentless. */
  aggression: number;
  pokes: readonly AiOption[];
  specials: readonly AiOption[];
  /** Confirmed strings: each step is a button plus optional direction. */
  combos: readonly { need: 'ground' | 'launch'; steps: readonly string[]; range: number; w: number }[];
}
export interface AiOption {
  input: string;
  min: number;
  max: number;
  w: number;
  when?: 'marks' | 'nomarks' | 'air' | 'foeAir';
}

/** Who a character is, as shown on the select screen. Original characters say so plainly. */
export interface CharacterSource {
  /** Franchise or 'Original'. Never a franchise name for a character that is not licensed or user-provided. */
  title: string;
  original: boolean;
}

/**
 * A generic charge gauge. Filled by the fighter's own hits, its blocks and the hits it takes; capped at `max`.
 * Only a character that declares `mechanic.gauge` has one. What a full gauge does is set by `mechanic.payoff`.
 */
export interface GaugeRules {
  onHit: number;
  onBlock: number;
  onHurt: number;
  max: number;
}

/**
 * How a fighter takes hits. Multipliers on the attack's own values, so the same move feels different on
 * different bodies. 1 = the move's own value.
 */
export interface HitReaction {
  /** Scales the victim's stun after a hit. */
  stun: number;
  /** Scales the knockback the victim takes on the ground. */
  push: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  fullName: string;
  epithet: string;
  style: string;
  bio: string;
  /** Short archetype label, for example 'Close pressure'. */
  role: string;
  source: CharacterSource;
  colors: { main: string; accent: string; dark: string };
  stats: CharacterStats;
  moves: Readonly<Record<string, MoveDef>>;
  commands: readonly Command[];
  projectiles: Readonly<Record<string, ProjectileDef>>;
  zones: Readonly<Record<string, ZoneDef>>;
  sequences: Readonly<Record<string, SequenceDef>>;
  /** Sound slots: a logical id (as used by cues and hits) to the sound it plays for this fighter. */
  sfx: Readonly<Record<string, string>>;
  reaction: HitReaction;
  /** The unique mechanic, described for the HUD and move list. */
  mechanic: { name: string; text: string; max: number; gauge?: GaugeRules; payoff?: 'surge' | 'grain' };
  ai: AiProfile;
  /** Move list shown in the pause menu. */
  guide: readonly { input: string; name: string; note: string }[];
}
