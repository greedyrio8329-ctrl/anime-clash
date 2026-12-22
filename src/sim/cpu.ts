import { Btn, type AiOption, type CharacterDef } from './types.ts';
import { alive, foesOf, targetOf, type World } from './world.ts';
import { makeRng, type Rng } from './rng.ts';

/**
 * CPU opponent. It only produces the same input bits a player can press. It chooses from the character's
 * AI profile: pokes by distance, confirmed strings after a hit, and guarding when the opponent attacks.
 */
export interface Brain {
  rng: Rng;
  cool: number;
  queue: { bits: number; hold: number }[];
  guard: number;
  seenMove: string | null;
  def: CharacterDef;
}

export function makeBrain(def: CharacterDef, seed: number): Brain {
  return { rng: makeRng(seed), cool: 40, queue: [], guard: 0, seenMove: null, def };
}

const NAMED: Record<string, number> = { LIGHT: Btn.LIGHT, HEAVY: Btn.HEAVY, SPECIAL: Btn.SPECIAL, THROW: Btn.THROW, SUPER: Btn.SUPER, JUMP: Btn.JUMP, GUARD: Btn.GUARD };

/** Parses 'FWD HEAVY', 'BACK SPECIAL', 'LIGHT' into a direction-relative button press. */
export function parseInput(input: string): { btn: number; dir: 'fwd' | 'back' | 'none' } {
  const parts = input.split(' ');
  const dir = parts.length === 2 ? (parts[0] === 'FWD' ? 'fwd' : 'back') : 'none';
  const name = parts[parts.length - 1]!;
  const btn = NAMED[name];
  if (btn === undefined) throw new Error(`Unknown CPU input "${input}"`);
  return { btn, dir };
}

/** Whether an option's `when` condition holds. Each character supplies its own 'marks' meaning. */
function allowed(o: AiOption, w: World, index: number): boolean {
  const me = w.f[index]!;
  const opp = targetOf(w, me) ?? me;
  switch (o.when) {
    case undefined: return true;
    case 'marks': return me.def.ai.marks?.(w, me.side) ?? false;
    case 'nomarks': return !(me.def.ai.marks?.(w, me.side) ?? false);
    case 'air': return me.y > 0;
    case 'foeAir': return opp.y > 0;
  }
}

function pick(brain: Brain, opts: readonly AiOption[], dist: number, w: World, index: number): AiOption | null {
  const ok = opts.filter((o) => dist >= o.min && dist <= o.max && allowed(o, w, index));
  const total = ok.reduce((s, o) => s + o.w, 0);
  if (total <= 0) return null;
  let r = brain.rng.next() * total;
  for (const o of ok) {
    r -= o.w;
    if (r <= 0) return o;
  }
  return ok[ok.length - 1] ?? null;
}

/**
 * Input bits for this tick for the CPU-controlled fighter at `index`.
 *
 * `target` is the foe the team has chosen to focus (its index in `w.f`). Without it the fighter picks the
 * nearest living foe. `assist` means the team's leader is attacking, so this fighter should join in
 * sooner. Teammates close by make it step away instead of crowding them.
 */
export function think(w: World, brain: Brain, index: number, target?: number, assist = false): number {
  const me = w.f[index]!;
  if (!alive(me)) return 0;
  const chosen = target !== undefined ? w.f[target] : undefined;
  const opp = chosen && alive(chosen) && chosen.side !== me.side ? chosen : targetOf(w, me);
  if (!opp) return 0;
  const dist = Math.abs(opp.x - me.x);
  const toward = opp.x > me.x ? Btn.RIGHT : Btn.LEFT;
  const away = toward === Btn.RIGHT ? Btn.LEFT : Btn.RIGHT;
  const ai = brain.def.ai;

  // React to any foe that starts an attack in range, not only the one it is targeting.
  const threat = foesOf(w, me).filter((f) => f.move).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
  if (threat && threat.move && threat.move.id !== brain.seenMove) {
    brain.seenMove = threat.move.id;
    if (Math.abs(threat.x - me.x) < 170 && brain.rng.next() < ai.aggression * 0.9 && threat.move.kind !== 'throw') brain.guard = 14;
  }
  if (!threat) brain.seenMove = null;
  if (brain.guard > 0) {
    brain.guard--;
    return away;
  }
  if (brain.cool > 0) brain.cool--;

  // Keep out of a teammate's space: step away from one that is level with us and close.
  const crowd = w.f.find((a) => a !== me && a.side === me.side && alive(a) && Math.abs(a.x - me.x) < 34 && Math.abs(a.z - me.z) < 30);
  if (crowd && !me.move && (me.state === 'stand' || me.state === 'walk') && brain.rng.next() < 0.5) {
    return me.x >= crowd.x ? Btn.RIGHT : Btn.LEFT;
  }

  if (brain.queue.length) {
    const q = brain.queue[0]!;
    if (q.hold > 0) {
      q.hold--;
      return q.bits;
    }
    brain.queue.shift();
    return 0;
  }

  // Confirmed string after our last hit.
  if (me.state === 'attack' && me.contact && ai.combos.length) {
    const c = ai.combos[0]!;
    if (dist <= c.range && brain.rng.next() < 0.7) {
      for (const s of c.steps) brain.queue.push({ bits: parseInput(s).btn | (parseInput(s).dir === 'fwd' ? toward : 0), hold: 3 });
      return 0;
    }
  }

  if (me.state === 'attack' || me.state === 'hit' || me.state === 'down' || me.state === 'getup' || me.state === 'land' || me.state === 'squat' || me.state === 'ko') return 0;

  // An assist comes in sooner than the usual pause, but only half the time, so teammates do not all pile in.
  const joins = assist && brain.rng.next() < 0.5;
  if (brain.cool === 0 || joins) {
    const pool = dist <= 230 ? [...ai.pokes, ...ai.specials] : ai.specials;
    const o = pick(brain, pool, dist, w, index);
    if (o) {
      const p = parseInput(o.input);
      const dirBits = p.dir === 'fwd' ? toward : p.dir === 'back' ? away : 0;
      brain.cool = Math.round(14 + brain.rng.next() * 18 * (1.2 - ai.aggression));
      return p.btn | dirBits;
    }
  }

  // Movement toward the preferred range.
  if (dist > ai.range + 30) return toward;
  if (dist < ai.range - 40 && brain.rng.next() < 0.02) return away;
  return brain.rng.next() < 0.01 ? Btn.UP : 0;
}
