import { makeBrain, think, type Brain } from './cpu.ts';
import { Btn } from './types.ts';
import { alive, livingOf, step, targetOf, type Event, type Fighter, type World } from './world.ts';

/**
 * Team management, kept apart from fighter combat. It decides who each side's player controls, which foe a
 * side focuses on, and what every CPU-controlled fighter presses. The combat rules in `world.ts` only see the
 * button bits it is given.
 *
 * Human control: one player per match, on side 0. The player controls one fighter at a time (the "primary").
 * Pressing SWITCH hands control to the next living teammate. When the primary is knocked out, control passes
 * to a living teammate automatically.
 */

/** Ticks before a second switch is accepted. Stops button mashing from cycling through the team. */
export const SWITCH_COOLDOWN = 20;

export interface Control {
  /** One brain per fighter index. Only fighters that are not controlled by the player use theirs. */
  readonly brains: Brain[];
  /** Input bits seen last tick, for edge detection on SWITCH. */
  hold: number;
  cool: number;
}

export function makeControl(w: World, seed: number): Control {
  return {
    brains: w.f.map((f) => makeBrain(f.def, seed * 31 + f.index * 17 + 7)),
    hold: 0,
    cool: 0,
  };
}

/** The fighter a side is currently controlled through, or null when the side has nobody left. */
export function playerOf(w: World, side: 0 | 1): Fighter | null {
  return w.f.find((f) => f.side === side && f.player && alive(f)) ?? null;
}

/**
 * The fighter a side's CPU plays around: the player on side 0 when they are alive, otherwise the first living
 * member. Side 1 has no player, so its leader is the first living fighter.
 */
export function leaderOf(w: World, side: 0 | 1): Fighter | null {
  return playerOf(w, side) ?? livingOf(w, side)[0] ?? null;
}

/**
 * Makes sure side 0 always has a player-controlled fighter while anyone is alive. Called after a knockout so
 * control never sits on a body on the floor.
 */
export function ensurePlayer(w: World, side: 0 | 1): void {
  if (playerOf(w, side)) return;
  const next = livingOf(w, side)[0];
  if (!next) return;
  for (const f of w.f) if (f.side === side) f.player = false;
  next.player = true;
}

/**
 * Hands control to the next living teammate after the current primary, in slot order, wrapping around.
 * Returns false when there is no other living teammate to switch to.
 */
export function switchPlayer(w: World, side: 0 | 1): boolean {
  const cur = w.f.find((f) => f.side === side && f.player);
  const team = w.f.filter((f) => f.side === side);
  if (!cur) return false;
  const start = team.indexOf(cur);
  for (let k = 1; k < team.length; k++) {
    const cand = team[(start + k) % team.length]!;
    if (!alive(cand)) continue;
    cur.player = false;
    cand.player = true;
    return true;
  }
  return false;
}

/** The foe each side is focusing: the one nearest its leader. Teammates all press toward it. */
function focusOf(w: World, side: 0 | 1): number | undefined {
  const leader = leaderOf(w, side);
  if (!leader) return undefined;
  return targetOf(w, leader)?.index;
}

/**
 * Button bits for every fighter this tick, indexed like `w.f`. `human` is the player's device bits. A
 * SWITCH press (new bit this tick) moves control to the next teammate, subject to a short cooldown.
 */
export function controlBits(w: World, ctl: Control, human: number): number[] {
  if (ctl.cool > 0) ctl.cool--;
  if (human & Btn.SWITCH && !(ctl.hold & Btn.SWITCH) && ctl.cool === 0) {
    if (switchPlayer(w, 0)) ctl.cool = SWITCH_COOLDOWN;
  }
  ctl.hold = human;
  ensurePlayer(w, 0);

  const focus: [number | undefined, number | undefined] = [focusOf(w, 0), focusOf(w, 1)];
  const leaders: [Fighter | null, Fighter | null] = [leaderOf(w, 0), leaderOf(w, 1)];

  return w.f.map((f) => {
    if (!alive(f)) return 0;
    if (f.player && f.side === 0) return human;
    const brain = ctl.brains[f.index];
    if (!brain) return 0;
    const lead = leaders[f.side];
    // A teammate joins in when its leader is attacking, so the team reacts to the player's pressure.
    const assist = lead !== null && lead !== f && lead.move !== null;
    return think(w, brain, f.index, focus[f.side], assist);
  });
}

/** One match tick with the team controller: the player's bits plus every CPU fighter's decisions. */
export function advance(w: World, ctl: Control, human: number): Event[] {
  const ev = step(w, controlBits(w, ctl, human));
  // A knockout during this tick moves control now, not on the next one.
  ensurePlayer(w, 0);
  return ev;
}
