import { hit } from './hits.ts';
import { makeRng, type Rng } from './rng.ts';
import { Btn, TPS, type CharacterDef, type Cue, type HitDef, type HitWindow, type MoveDef, type ProjectileDef, type ZoneDef } from './types.ts';

/**
 * The fight. Pure data in, pure data out: call `step` once per tick with each side's input bits and read
 * back the events it produced. Nothing here touches the DOM, audio or rendering.
 */

export const STAGE_HALF = 230;
export const DEPTH_MAX = 46;
const BODY_DEPTH = 30;
/** Spacing between victims pulled by one attack: wider than the widest body (42), so they stack without overlapping. */
const PULL_STACK = 48;
/** Half the depth gap between the two pull lanes. */
const PULL_LANE = 16;
/** Teams hold 1 to MAX_SIDE fighters. Fighter ids are indices into `World.f`. */
export const MAX_SIDE = 6;
/** Ids live in a 16-slot space in `doneWindows` so one attack can hit several victims once each. */
const VICTIM_SLOTS = 16;
const BUFFER = 8;
const ROUNDS_TO_WIN = 2;
const ROUND_TICKS = 99 * TPS;
const ROUND_END_TICKS = 150;
const BUTTONS = ['SUPER', 'SPECIAL', 'THROW', 'HEAVY', 'LIGHT'] as const;
const BTN_BIT: Record<(typeof BUTTONS)[number] | 'JUMP' | 'GUARD', number> = {
  SUPER: Btn.SUPER, SPECIAL: Btn.SPECIAL, THROW: Btn.THROW, HEAVY: Btn.HEAVY, LIGHT: Btn.LIGHT, JUMP: Btn.JUMP, GUARD: Btn.GUARD,
};

export type State = 'stand' | 'walk' | 'squat' | 'air' | 'attack' | 'hit' | 'land' | 'down' | 'getup' | 'grabbed' | 'ko';

export interface Fighter {
  /** Team side, 0 or 1. */
  side: 0 | 1;
  /** Position in `World.f`. Stable for the whole match. */
  index: number;
  /** Position within the side's team, used for start positions. */
  slot: number;
  /** True for the fighter the human controls. Switching moves this flag between teammates. */
  player: boolean;
  def: CharacterDef;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  facing: 1 | -1;
  hp: number;
  meter: number;
  /** Guard gauge: breaks when it runs out. */
  guardGauge: number;
  state: State;
  /** Clip currently playing and its tick. */
  clip: string;
  ct: number;
  move: MoveDef | null;
  /** Tick within the current move. */
  mt: number;
  drag: number;
  grav: number;
  timer: number;
  /** Set while the victim is airborne from a launch. */
  launched: boolean;
  bounced: boolean;
  inv: number;
  moveInv: boolean;
  hitsTaken: number;
  hitsTakenT: number;
  fuses: number;
  /** Attacker flags, reset per move. */
  contact: boolean;
  victimHit: boolean;
  doneWindows: Set<number>;
  /** Input state. */
  prev: number;
  buf: Record<string, number>;
  holdFwd: boolean;
  holdBack: boolean;
  /** Walking direction this tick, -1 back, 1 forward, 0 none. */
  walkDir: -1 | 0 | 1;
  slow: number;
  lastHitT: number;
  hitClip: string;
  /** Scratch for resolving the buffer when a move starts. */
  flashed: boolean;
  /** Charge gauge for characters with `mechanic.gauge`. 0 for everyone else. */
  gauge: number;
  /** Ticks of surge left (a full-gauge special). 0 when inactive. */
  surgeT: number;
  /** Attacker that is pulling this fighter, and the distance it stops at. */
  pullFrom: number;
  pullStop: number;
  pullSpeed: number;
  /** Depth lane a pulled fighter is drawn into (two lanes per column, so a queue fits on the stage). */
  pullZ: number;
  /** Hits this fighter can still absorb during its move's armour window. */
  armorLeft: number;
}

/** Surge lasts six seconds, adds 20% damage and makes pulls 50% stronger. */
export const SURGE_TICKS = 360;
const SURGE_DMG = 1.2;
const SURGE_PULL = 1.5;
/** Grain payoff: the staggering heavy's stun is stretched by this factor. */
const GRAIN_STUN = 1.5;

export interface Zone extends ZoneDef {
  owner: 0 | 1;
  x: number; z: number; age: number;
}
export interface Shot {
  def: ProjectileDef;
  owner: 0 | 1;
  /** Index of the fighter that fired it. */
  shooter: number;
  x: number; y: number; z: number; vx: number; vy: number; life: number;
  name: string;
  facing: 1 | -1;
}

export type Event =
  | { t: 'fx'; id: string; x: number; y: number; z: number; facing: 1 | -1; by: 0 | 1 }
  | { t: 'sfx'; id: string; by?: 0 | 1 }
  | { t: 'shake'; power: number }
  | { t: 'hit'; by: 0 | 1; victim: 0 | 1; from: number; to: number; strength: string; dmg: number; blocked: boolean; combo: number; x: number; z: number; move?: MoveDef['kind'] }
  | { t: 'ko'; who: number; side: 0 | 1; x: number; z: number }
  | { t: 'clash'; x: number; y: number; z: number }
  | { t: 'flash'; frames: number; by: 0 | 1; kind: MoveDef['kind']; x: number; z: number }
  | { t: 'round'; winner: 0 | 1 | null; over: boolean; match: 0 | 1 | null }
  | { t: 'start'; round: number };

export interface World {
  tick: number;
  rng: Rng;
  /** All fighters, side 0 first, in team order. One-vs-one is `[a, b]`. */
  f: Fighter[];
  zones: Zone[];
  shots: Shot[];
  freeze: number;
  timer: number;
  wins: [number, number];
  round: number;
  /** Ticks left in the round-over pause; 0 while fighting. */
  over: number;
  matchOver: 0 | 1 | null;
  events: Event[];
}

export function makeFighter(side: 0 | 1, def: CharacterDef, index: number = side, slot = 0, player = side === 0 && slot === 0): Fighter {
  return {
    side, index, slot, player, def, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, facing: side === 0 ? 1 : -1,
    hp: def.stats.hp, meter: 0, guardGauge: 100, state: 'stand', clip: 'idle', ct: 0, move: null, mt: 0, drag: 1, grav: 1, timer: 0,
    launched: false, bounced: false, inv: 0, moveInv: false, hitsTaken: 0, hitsTakenT: 0, fuses: 0,
    contact: false, victimHit: false, doneWindows: new Set(), prev: 0, buf: {}, holdFwd: false, holdBack: false,
    walkDir: 0, slow: 1, lastHitT: -999, hitClip: 'hurtHigh', flashed: false,
    gauge: 0, surgeT: 0, pullFrom: -1, pullStop: 0, pullSpeed: 0, pullZ: 0, armorLeft: 0,
  };
}

/** One-vs-one: the two single-fighter teams. */
export function makeWorld(a: CharacterDef, b: CharacterDef, seed = 1): World {
  return makeBattle([[a], [b]], seed);
}

/**
 * A match between two teams. Each team has 1 to MAX_SIDE fighters, and the two sides may differ in size.
 * The first fighter of side 0 starts under the player's control.
 */
export function makeBattle(teams: readonly (readonly CharacterDef[])[], seed = 1): World {
  if (teams.length !== 2) throw new Error(`A battle has two teams; got ${teams.length}`);
  const f: Fighter[] = [];
  teams.forEach((team, side) => {
    if (team.length < 1 || team.length > MAX_SIDE) throw new Error(`Team ${side} needs 1 to ${MAX_SIDE} fighters; got ${team.length}`);
    team.forEach((def, slot) => {
      f.push(makeFighter(side as 0 | 1, def, f.length, slot, side === 0 && slot === 0));
    });
  });
  const w: World = {
    tick: 0, rng: makeRng(seed), f, zones: [], shots: [], freeze: 0,
    timer: ROUND_TICKS, wins: [0, 0], round: 1, over: 0, matchOver: null, events: [],
  };
  startRound(w);
  w.events.push({ t: 'start', round: 1 });
  return w;
}

/** Fighters still in the round: not knocked out. */
export function alive(f: Fighter): boolean {
  return f.state !== 'ko';
}

export function livingOf(w: World, side: 0 | 1): Fighter[] {
  return w.f.filter((f) => f.side === side && alive(f));
}

export function foesOf(w: World, f: Fighter): Fighter[] {
  return w.f.filter((o) => o.side !== f.side && alive(o));
}

/** The nearest living opponent. Ties go to the lower index. Null when the other side is gone. */
export function targetOf(w: World, f: Fighter): Fighter | null {
  let best: Fighter | null = null;
  let bestD = Infinity;
  for (const o of foesOf(w, f)) {
    const d = Math.abs(o.x - f.x) + Math.abs(o.z - f.z) * 0.5;
    if (d < bestD) { best = o; bestD = d; }
  }
  return best;
}

/** Summed hit points of a side's living fighters. Used to decide a round on time. */
export function teamHp(w: World, side: 0 | 1): number {
  return livingOf(w, side).reduce((s, f) => s + f.hp, 0);
}

/** Start positions: side 0 on the left, side 1 on the right, two depth rows, columns outward. */
function layout(f: Fighter): void {
  const col = Math.floor(f.slot / 2);
  const row = f.slot % 2;
  f.x = (f.side === 0 ? -1 : 1) * (140 + col * 40);
  f.z = row * 34;
}

function startRound(w: World): void {
  w.timer = ROUND_TICKS;
  w.zones = [];
  w.shots = [];
  w.freeze = 0;
  for (const f of w.f) {
    layout(f);
    f.y = 0; f.vx = 0; f.vy = 0; f.vz = 0;
    f.facing = f.side === 0 ? 1 : -1;
    f.hp = f.def.stats.hp; f.meter = 0; f.guardGauge = 100; f.state = 'stand'; f.clip = 'idle'; f.ct = 0;
    f.move = null; f.mt = 0; f.drag = 1; f.grav = 1; f.timer = 0; f.launched = false; f.bounced = false;
    f.inv = 0; f.moveInv = false; f.hitsTaken = 0; f.hitsTakenT = 0; f.fuses = 0; f.buf = {}; f.slow = 1;
    f.contact = false; f.victimHit = false; f.doneWindows.clear(); f.lastHitT = -999;
  }
}

/** Derived per-fighter input bits for this tick. */
function readInput(f: Fighter, bits: number): void {
  const fwd = f.facing === 1 ? Btn.RIGHT : Btn.LEFT;
  const back = f.facing === 1 ? Btn.LEFT : Btn.RIGHT;
  f.holdFwd = (bits & fwd) !== 0;
  f.holdBack = (bits & back) !== 0 || (bits & Btn.GUARD) !== 0;
  for (const k of [...BUTTONS, 'JUMP'] as const) {
    const bit = BTN_BIT[k];
    if (bits & bit && !(f.prev & bit)) f.buf[k] = BUFFER;
  }
  f.prev = bits;
}

function decay(f: Fighter): void {
  for (const k of Object.keys(f.buf)) {
    const v = (f.buf[k] ?? 0) - 1;
    if (v > 0) f.buf[k] = v;
    else delete f.buf[k];
  }
  if (f.inv > 0) f.inv--;
  if (f.hitsTakenT > 0) f.hitsTakenT--;
  else f.hitsTaken = 0;
}

function airborne(f: Fighter): boolean {
  return f.y > 0 || f.vy !== 0 || f.state === 'air';
}

/** Whether `m` may start now, given the fighter's current move, state and meter. */
function canStart(f: Fighter, m: MoveDef): boolean {
  if (m.cost !== undefined && f.meter < m.cost) return false;
  if (f.state === 'attack' && f.move) return canCancel(f, m);
  if (f.state === 'stand' || f.state === 'walk') return true;
  if (f.state === 'air') return m.air === true;
  return false;
}

function canCancel(f: Fighter, m: MoveDef): boolean {
  const cur = f.move;
  if (!cur) return false;
  for (const r of cur.cancel ?? []) {
    if (f.mt < r.from || f.mt > r.to) continue;
    if (r.on === 'hit' && !f.victimHit) continue;
    if (r.on === 'contact' && !f.contact && !f.victimHit) continue;
    const kindOk = (k: string): boolean =>
      (k === '#special' && m.kind === 'special') || (k === '#super' && (m.kind === 'super' || m.kind === 'ultimate')) || r.into.includes(m.id);
    if (r.into.some(kindOk)) return true;
  }
  return false;
}

function matchCommand(f: Fighter): MoveDef | null {
  const air = airborne(f);
  for (const k of BUTTONS) {
    if (!f.buf[k]) continue;
    for (const c of f.def.commands) {
      if (c.btn !== k || c.air !== air) continue;
      if (c.dir === 'fwd' && !f.holdFwd) continue;
      if (c.dir === 'back' && !f.holdBack) continue;
      const m = f.def.moves[c.move];
      if (!m) continue;
      if (c.full && f.meter < (m.cost ?? 0)) continue;
      if (!canStart(f, m)) continue;
      return m;
    }
  }
  return null;
}

function startMove(w: World, f: Fighter, m: MoveDef, consume: string | null): void {
  if (f.state === 'attack' && f.move && consume) f.buf[consume] = 0;
  const opp = targetOf(w, f);
  if (m.cost) f.meter -= m.cost;
  if (m.kind === 'special' && f.def.mechanic.payoff === 'surge' && f.gauge >= (f.def.mechanic.gauge?.max ?? Infinity)) {
    f.gauge = 0;
    f.surgeT = SURGE_TICKS;
  }
  f.state = 'attack';
  f.move = m;
  f.armorLeft = m.armor ? m.armor[2] : 0;
  f.mt = 0;
  f.drag = 1;
  f.grav = 1;
  f.contact = false;
  f.victimHit = false;
  f.doneWindows.clear();
  f.moveInv = false;
  if (!airborne(f) && opp) {
    f.vy = 0;
    f.facing = Math.sign(opp.x - f.x) === 0 ? f.facing : (Math.sign(opp.x - f.x) as 1 | -1);
  } else if (!airborne(f)) {
    f.vy = 0;
  }
  f.clip = m.clip;
  f.ct = 0;
  if (m.flash) {
    w.freeze = m.flash;
    f.flashed = true;
    w.events.push({ t: 'flash', frames: m.flash, by: f.side, kind: m.kind, x: f.x, z: f.z });
  }
  if (consume) for (const k of Object.keys(f.buf)) if (k !== consume) delete f.buf[k];
  f.buf = {};
}

function fxAt(w: World, f: Fighter, id: string, x = 0, y = 0): void {
  w.events.push({ t: 'fx', id, x: f.x + f.facing * x, y: f.y + y, z: f.z, facing: f.facing, by: f.side });
}

/** Overlap of an attack box with a fighter's body. */
function boxHits(att: Fighter, box: { x: number; y: number; w: number; h: number; d: number }, vic: Fighter): boolean {
  const a0 = att.x + att.facing * box.x;
  const a1 = att.x + att.facing * (box.x + box.w);
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
  const hw = vic.def.stats.width / 2;
  if (hi < vic.x - hw || lo > vic.x + hw) return false;
  const ay0 = att.y + box.y, ay1 = ay0 + box.h;
  if (ay1 < vic.y || ay0 > vic.y + vic.def.stats.height) return false;
  return Math.abs(att.z - vic.z) < (box.d + BODY_DEPTH) / 2;
}

function victimOpen(v: Fighter): boolean {
  return v.inv <= 0 && !v.moveInv && v.state !== 'down' && v.state !== 'getup' && v.state !== 'grabbed' && v.state !== 'ko';
}

interface Contact {
  att: Fighter;
  vic: Fighter;
  hit: HitDef;
  x: number; y: number; z: number;
}

/** Adds to a fighter's charge gauge for one event, if its character has one. Capped at the gauge's maximum. */
function gainGauge(f: Fighter, key: 'onHit' | 'onBlock' | 'onHurt'): void {
  const r = f.def.mechanic.gauge;
  if (!r) return;
  f.gauge = Math.min(r.max, f.gauge + r[key]);
}

/**
 * Grain payoff. A heavy or massive heavy hit from a full gauge stretches the stun and spends the gauge. Returns
 * the stun multiplier to use (1 when there is no payoff). Called once per landed hit, before the gauge gains.
 */
function grainPayoff(att: Fighter, h: HitDef): number {
  const r = att.def.mechanic.gauge;
  if (!r || att.def.mechanic.payoff !== 'grain' || att.gauge < r.max) return 1;
  if (att.move?.kind !== 'heavy' || (h.strength !== 'heavy' && h.strength !== 'massive')) return 1;
  att.gauge = 0;
  return GRAIN_STUN;
}

function resolve(w: World, c: Contact, mutual: boolean): void {
  const { att, vic, hit: h } = c;
  const away = Math.sign(vic.x - att.x) || att.facing;
  // The attacker's move kind, for effects only. Read-only: it does not change any combat value.
  const moveKind = att.move?.kind;
  const blockable = vic.y <= 0 && vic.state !== 'attack' && (vic.holdBack && Math.sign(att.x - vic.x) === vic.facing);
  att.contact = true;
  att.lastHitT = w.tick;
  if (blockable && !h.spike && !h.launch) {
    vic.hp = Math.max(0, vic.hp - Math.round(h.dmg * (h.chip ?? 0)));
    vic.meter = Math.min(vic.def.mechanic.max, vic.meter + h.meter * 0.5);
    vic.guardGauge = (vic.guardGauge ?? 100) - h.guard;
    if (vic.guardGauge <= 0) {
      vic.guardGauge = 100;
      vic.state = 'hit'; vic.timer = 72; vic.clip = 'guardBreak'; vic.ct = 0;
      vic.vx = away * h.push;
      w.events.push({ t: 'sfx', id: 'stamp.big' });
    } else {
      vic.state = 'hit'; vic.timer = h.block; vic.clip = 'guardHit'; vic.ct = 0;
      vic.vx = away * h.push * 0.35;
    }
    vic.move = null;
    w.freeze = Math.max(w.freeze, h.stop - 2);
    att.victimHit = true;
    gainGauge(vic, 'onBlock');
    fxAt(w, vic, 'guard', 0, 60);
    w.events.push({ t: 'hit', by: att.side, victim: vic.side, from: att.index, to: vic.index, strength: h.strength, dmg: 0, blocked: true, combo: 0, x: c.x, z: c.z, move: moveKind });
    w.events.push({ t: 'sfx', id: 'hit.light' });
    w.events.push({ t: 'shake', power: 1 });
    return;
  }

  if (vic.hitsTakenT <= 0) vic.hitsTaken = 0;
  vic.hitsTaken++;
  vic.hitsTakenT = 50;
  const scale = Math.max(0.4, 1 - 0.08 * (vic.hitsTaken - 1));
  const dmg = Math.max(1, Math.round(h.dmg * scale * (att.surgeT > 0 ? SURGE_DMG : 1)));
  // Grain payoff: a heavy hit from a full gauge stretches the stun. Only heavy and massive hits qualify.
  const stunMul = grainPayoff(att, h);
  vic.hp = Math.max(0, vic.hp - dmg);
  att.meter = Math.min(att.def.mechanic.max, att.meter + h.meter);
  vic.meter = Math.min(vic.def.mechanic.max, vic.meter + h.meter * 0.5);
  if (h.tag === 'fuse') {
    vic.fuses = Math.min(3, vic.fuses + 1);
  }
  gainGauge(att, 'onHit');
  gainGauge(vic, 'onHurt');
  // Armour (Stone Stance): inside its window the hit lands and deals damage, but the fighter neither staggers nor
  // leaves the move. Each armoured hit uses up one of the move's absorb count.
  const armour = vic.move?.armor;
  if (vic.state === 'attack' && armour && vic.mt >= armour[0] && vic.mt <= armour[1] && vic.armorLeft > 0) {
    vic.armorLeft--;
    w.events.push({ t: 'hit', by: att.side, victim: vic.side, from: att.index, to: vic.index, strength: h.strength, dmg, blocked: false, combo: 0, x: c.x, z: c.z, move: moveKind });
    w.events.push({ t: 'sfx', id: 'stone.plant' });
    fxAt(w, vic, 'guard', 0, 60);
    return;
  }
  const airHit = vic.state === 'air' || vic.launched;
  if (h.pull && !airHit) {
    // A pull draws the grounded victim in. It is not a knockback, so it keeps the hit's stun but no launch.
    const toward = Math.sign(att.x - vic.x) || att.facing;
    vic.state = 'hit';
    vic.timer = Math.max(1, Math.round(h.stun * vic.def.reaction.stun * stunMul));
    vic.hitClip = 'hurtHigh';
    vic.clip = vic.hitClip;
    vic.ct = 0;
    vic.vx = toward * h.pull.speed * (att.surgeT > 0 ? SURGE_PULL : 1);
    vic.move = null;
    vic.pullFrom = att.index;
    // Victims pulled by the same attack queue up: they share a column, one on each depth lane, and each column
    // stops one body-width further out. Lanes sit 32 apart, so bodies on different lanes do not collide.
    let queued = 0;
    for (const o of w.f) if (o !== vic && o.pullFrom === att.index && o.pullStop > 0 && o.state === 'hit') queued++;
    vic.pullStop = h.pull.stop + Math.floor(queued / 2) * PULL_STACK;
    vic.pullZ = att.z + (queued % 2 ? PULL_LANE : -PULL_LANE);
    vic.pullSpeed = vic.vx ? Math.abs(vic.vx) : 0;
  } else if (h.launch || airHit) {
    const v = airHit && h.air ? h.air : (h.launch ?? [h.push * 0.5, 4]);
    vic.state = 'air';
    vic.launched = true;
    vic.bounced = false;
    vic.vx = away * v[0] / vic.def.stats.weight;
    vic.vy = h.spike ? -11 : v[1] / vic.def.stats.weight * 1.6;
    vic.move = null;
    vic.clip = vic.vy > 0 ? 'launched' : 'falling';
    vic.ct = 0;
  } else {
    vic.state = 'hit';
    vic.timer = Math.max(1, Math.round(h.stun * vic.def.reaction.stun * stunMul));
    vic.hitClip = h.react === 'low' ? 'hurtLow' : h.react === 'heavy' ? 'hurtHeavy' : 'hurtHigh';
    vic.clip = vic.hitClip;
    vic.ct = 0;
    vic.vx = away * h.push * 0.5 * vic.def.reaction.push;
    vic.move = null;
  }
  vic.lastHitT = w.tick;
  att.victimHit = true;
  w.freeze = Math.max(w.freeze, h.stop);
  const sx = vic.x + 0.1 * vic.def.stats.width * away * 0;
  w.events.push({ t: 'fx', id: h.fx, x: c.x || sx, y: c.y, z: c.z, facing: att.facing, by: att.side });
  w.events.push({ t: 'fx', id: 'spark', x: c.x || sx, y: c.y, z: c.z, facing: att.facing, by: att.side });
  w.events.push({ t: 'sfx', id: `hit.${h.strength}`, by: att.side });
  w.events.push({ t: 'shake', power: { light: 1, medium: 2, heavy: 3, massive: 5 }[h.strength] ?? 2 });
  w.events.push({ t: 'hit', by: att.side, victim: vic.side, from: att.index, to: vic.index, strength: h.strength, dmg, blocked: false, combo: vic.hitsTaken, x: c.x, z: c.z, move: moveKind });
  void mutual;
}

function clashWith(w: World, a: Fighter, b: Fighter): void {
  const x = (a.x + b.x) / 2;
  for (const f of [a, b]) {
    f.move = null; f.state = 'hit'; f.timer = 16; f.clip = 'clash'; f.ct = 0; f.vx = -f.facing * 2.5;
    f.victimHit = true; f.contact = true;
  }
  w.freeze = Math.max(w.freeze, 8);
  w.events.push({ t: 'clash', x, y: 40, z: (a.z + b.z) / 2 });
  w.events.push({ t: 'sfx', id: 'stamp' });
  w.events.push({ t: 'shake', power: 2 });
}

/** Hooks: the named unique mechanics a move's cue can trigger. */
function hook(w: World, f: Fighter, id: string): void {
  const opp = targetOf(w, f);
  switch (id) {
    case 'fuse':
      if (opp) opp.fuses = Math.min(3, opp.fuses + 1);
      break;
    case 'detonate': {
      if (!opp || opp.fuses <= 0) break;
      const n = opp.fuses;
      opp.fuses = 0;
      resolve(w, { att: f, vic: opp, hit: hit(n >= 2 ? 'heavy' : 'medium', 14 * n, 'burst.gold', { stop: 6 }), x: opp.x, y: 70, z: opp.z }, false);
      w.events.push({ t: 'shake', power: 4 });
      break;
    }
    case 'pool.tip':
      spawnZone(w, f, f.x + f.facing * 120, f.z);
      break;
    case 'inkstep':
      if (!opp) break;
      f.x = opp.x - f.facing * 60;
      f.z = opp.z;
      break;
    case 'thorns': {
      const def = f.def.projectiles.thorns;
      for (const z of w.zones) {
        if (z.owner !== f.side) continue;
        if (def) spawnShot(w, f, 'thorns', def, z.x, 0, z.z, 0);
        z.life = 0;
      }
      break;
    }
    default:
      throw new Error(`Unknown hook "${id}"`);
  }
}

function spawnZone(w: World, f: Fighter, x: number, z: number): void {
  const def = f.def.zones.ink ?? Object.values(f.def.zones)[0];
  if (!def) return;
  const mine = w.zones.filter((q) => q.owner === f.side && q.id === def.id);
  if (mine.length >= def.max) {
    const oldest = mine[0]!;
    oldest.life = 0;
  }
  w.zones.push({ ...def, owner: f.side, x, z, age: 0 });
  w.events.push({ t: 'fx', id: 'poolborn', x, y: 0, z, facing: f.facing, by: f.side });
}

function spawnShot(w: World, f: Fighter, name: string, def: ProjectileDef, x: number, y: number, z: number, vx: number): void {
  w.shots.push({ def, owner: f.side, shooter: f.index, x, y, z, vx: vx || def.vx * f.facing, vy: def.vy, life: def.life, name, facing: f.facing });
}

function runCue(w: World, f: Fighter, c: Cue): void {
  switch (c.do) {
    case 'fx': fxAt(w, f, c.id, c.x ?? 0, c.y ?? (c.socket ? 60 : 0)); break;
    case 'sfx': w.events.push({ t: 'sfx', id: c.id, by: f.side }); break;
    case 'shake': w.events.push({ t: 'shake', power: c.power }); break;
    case 'shot': break;
    case 'hook': hook(w, f, c.id); break;
    case 'spawn': {
      const def = f.def.projectiles[c.id];
      if (!def) throw new Error(`Unknown projectile "${c.id}"`);
      spawnShot(w, f, c.id, def, f.x + f.facing * c.x, f.y + c.y, f.z, 0);
      break;
    }
  }
}

function updateAttack(w: World, f: Fighter, opp: Fighter | null, contacts: Contact[]): void {
  const m = f.move!;
  f.mt++;
  for (const k of m.motion ?? []) {
    if (k.at !== f.mt) continue;
    if (k.vx !== undefined) f.vx = k.vx * f.facing;
    if (k.vy !== undefined) f.vy = k.vy;
    if (k.vz !== undefined) f.vz = k.vz;
    if (k.drag !== undefined) f.drag = k.drag;
    if (k.grav !== undefined) f.grav = k.grav;
  }
  if (m.step && opp && f.mt >= m.step.from && f.mt <= m.step.to) {
    const dist = Math.abs(opp.x - f.x);
    f.vx = dist > m.step.stop ? m.step.speed * f.facing : 0;
  }
  if (m.trackZ && opp && f.mt <= (m.hits?.[m.hits.length - 1]?.to ?? 0)) {
    f.vz = Math.max(-m.trackZ, Math.min(m.trackZ, opp.z - f.z));
  }
  for (const c of m.cues ?? []) if (c.at === f.mt) runCue(w, f, c);
  f.moveInv = !!m.inv && f.mt >= m.inv[0] && f.mt <= m.inv[1];
  const foes = foesOf(w, f);
  (m.hits ?? []).forEach((win: HitWindow, i: number) => {
    if (f.mt < win.from || f.mt > win.to) return;
    // Each window hits each victim at most once: the key combines the window and the victim's index.
    for (const vic of foes) {
      const key = i * VICTIM_SLOTS + vic.index;
      if (f.doneWindows.has(key) || !victimOpen(vic) || !boxHits(f, win.box, vic)) continue;
      f.doneWindows.add(key);
      contacts.push({ att: f, vic, hit: win.hit, x: f.x + f.facing * (win.box.x + win.box.w / 2), y: f.y + win.box.y + win.box.h / 2, z: f.z });
    }
  });
  if (opp && m.grab && f.mt === m.grab.at && !f.doneWindows.has(-1)) {
    f.doneWindows.add(-1);
    const dx = (opp.x - f.x) * f.facing;
    if (dx > 0 && dx <= m.grab.range && Math.abs(opp.z - f.z) <= m.grab.depth && opp.y <= 0 && victimOpen(opp) && !opp.holdBack) {
      contacts.push({ att: f, vic: opp, hit: hit('medium', 30, 'spark', { launch: [5, 6], stop: 8 }), x: opp.x, y: 60, z: opp.z });
    }
  }
  if (f.mt >= m.total) endMove(f);
}

function endMove(f: Fighter): void {
  f.move = null;
  f.moveInv = false;
  f.drag = 1;
  f.grav = 1;
  if (f.state === 'attack') f.state = airborne(f) ? 'air' : 'stand';
}

function updateShots(w: World): void {
  for (const s of w.shots) {
    const def = s.def;
    s.life--;
    s.vy -= def.grav;
    s.x += s.vx;
    s.y += s.vy;
    const foes = w.f.filter((o) => o.side !== s.owner && alive(o));
    const tracked = targetOf(w, w.f[s.shooter]!);
    if (def.trackZ && tracked) s.z += Math.max(-def.trackZ, Math.min(def.trackZ, tracked.z - s.z));
    if (def.trail && w.tick % 4 === 0) w.events.push({ t: 'fx', id: def.trail, x: s.x, y: s.y, z: s.z, facing: s.facing, by: s.owner });
    const ground = s.y <= 0;
    if (ground) s.y = 0;
    const b = def.box;
    const hw = b.w / 2;
    const owner = w.f[s.shooter]!;
    const touches = (opp: Fighter): boolean => {
      const hitBox = s.x + b.x - hw < opp.x + opp.def.stats.width / 2 && s.x + b.x + hw > opp.x - opp.def.stats.width / 2;
      const hitY = s.y + b.y < opp.y + opp.def.stats.height && s.y + b.y + b.h > opp.y;
      const hitZ = Math.abs(s.z - opp.z) < (b.d + BODY_DEPTH) / 2;
      return hitBox && hitY && hitZ && victimOpen(opp);
    };
    let direct = false;
    for (const opp of foes) {
      if (!touches(opp)) continue;
      direct = true;
      s.life = 0;
      resolve(w, { att: owner, vic: opp, hit: def.hit, x: s.x, y: s.y + 40, z: s.z }, false);
      break;
    }
    if (s.life <= 0 || ground) {
      if (def.blast) {
        w.events.push({ t: 'fx', id: def.blast.fx, x: s.x, y: s.y, z: s.z, facing: s.facing, by: s.owner });
        if (!direct) {
          const bb = def.blast.box;
          for (const opp of foes) {
            if (!victimOpen(opp)) continue;
            const near = Math.abs(opp.x - s.x) < bb.w / 2 + opp.def.stats.width / 2 && Math.abs(opp.z - s.z) < (bb.d + BODY_DEPTH) / 2;
            if (near) resolve(w, { att: owner, vic: opp, hit: def.hit, x: s.x, y: s.y + 40, z: s.z }, false);
          }
        }
      }
      if (def.leaves && !direct) spawnZone(w, owner, s.x, s.z);
      s.life = -1;
    }
  }
  w.shots = w.shots.filter((s) => s.life >= 0);
}

function updateZones(w: World): void {
  for (const z of w.zones) {
    z.age++;
    z.life--;
  }
  w.zones = w.zones.filter((z) => z.life > 0);
  for (const f of w.f) {
    f.slow = 1;
    for (const z of w.zones) {
      if (z.owner === f.side) continue;
      if (Math.abs(f.x - z.x) < z.radius && Math.abs(f.z - z.z) < z.radius * 0.6) f.slow = Math.min(f.slow, z.slow);
    }
  }
}

function pickClip(f: Fighter): string {
  switch (f.state) {
    case 'stand':
      if (f.holdBack && !f.holdFwd) return 'guard';
      return 'idle';
    case 'walk':
      return f.walkDir === 1 ? 'walkF' : 'walkB';
    case 'squat':
      return 'jumpSquat';
    case 'air':
      if (f.launched) return f.vy > 0 ? 'launched' : 'falling';
      return f.vy > 0 ? 'jumpUp' : 'jumpDown';
    case 'hit':
      return f.clip === 'guardHit' || f.clip === 'guardBreak' || f.clip === 'clash' ? f.clip : f.hitClip;
    case 'land':
      return 'land';
    case 'down':
      return 'down';
    case 'getup':
      return 'getup';
    case 'grabbed':
      return 'grabbed';
    case 'ko':
      return 'down';
    case 'attack':
      return f.move!.clip;
  }
}

function advanceTimers(f: Fighter): void {
  switch (f.state) {
    case 'squat':
      if (--f.timer <= 0) {
        f.state = 'air';
        f.vy = f.def.stats.jump;
        const dir = f.holdFwd ? f.facing : f.holdBack ? -f.facing : 0;
        f.vx = dir * f.def.stats.jumpX;
      }
      break;
    case 'hit':
      if (--f.timer <= 0) f.state = 'stand';
      break;
    case 'land':
      if (--f.timer <= 0) f.state = 'stand';
      break;
    case 'down':
      if (--f.timer <= 0) {
        f.state = 'getup';
        f.timer = 20;
        f.inv = 12;
      }
      break;
    case 'getup':
      if (--f.timer <= 0) f.state = 'stand';
      break;
  }
}

/** Marks a fighter knocked out: it stays on the field lying down, but takes no part in the round. */
function knockOut(w: World, f: Fighter): void {
  f.state = 'ko';
  f.clip = 'down';
  f.ct = 0;
  f.move = null;
  f.moveInv = false;
  f.drag = 1;
  f.grav = 1;
  f.launched = false;
  f.hp = 0;
  f.buf = {};
  w.events.push({ t: 'ko', who: f.index, side: f.side, x: f.x, z: f.z });
}

/**
 * Advance the world by one tick. `input[i]` holds the button bits for `w.f[i]`. A one-vs-one caller passes
 * `[player, cpu]`, the same as before teams existed.
 */
export function step(w: World, input: readonly number[]): Event[] {
  w.events = [];
  if (w.over > 0) {
    // The round-over pause always counts down, even after the match has ended, so loops that wait on it finish.
    w.over--;
    if (w.over === 0 && w.matchOver === null) {
      startRound(w);
      w.events.push({ t: 'start', round: w.round });
    }
    return w.events;
  }
  if (w.matchOver !== null) return w.events;
  for (const f of w.f) readInput(f, input[f.index] ?? 0);
  if (w.freeze > 0) {
    w.freeze--;
    w.tick++;
    return w.events;
  }
  w.tick++;
  w.timer--;
  for (const f of w.f) decay(f);

  // 1. Decide: buffered commands and jumps.
  for (const f of w.f) {
    if (!alive(f)) continue;
    if (f.state === 'stand' || f.state === 'walk' || f.state === 'air' || (f.state === 'attack' && f.move)) {
      const m = matchCommand(f);
      if (m) {
        const k = (['SUPER', 'SPECIAL', 'THROW', 'HEAVY', 'LIGHT'] as const).find((x) => f.buf[x]);
        startMove(w, f, m, k ?? null);
      }
    }
    if (f.buf.JUMP && (f.state === 'stand' || f.state === 'walk')) {
      f.buf.JUMP = 0;
      f.state = 'squat';
      f.timer = 4;
      f.vx = 0;
    }
  }

  // 2. Motion for each fighter's current state.
  const contacts: Contact[] = [];
  for (const f of w.f) {
    if (!alive(f)) continue;
    const opp = targetOf(w, f);
    if (f.state === 'attack' && f.move) {
      updateAttack(w, f, opp, contacts);
    } else if (f.state === 'stand' || f.state === 'walk') {
      const fwd = f.holdFwd, back = f.holdBack;
      f.walkDir = fwd && !back ? 1 : back && !fwd ? -1 : 0;
      f.state = f.walkDir ? 'walk' : 'stand';
      const speed = f.walkDir === 1 ? f.def.stats.walk : f.walkDir === -1 ? f.def.stats.back : 0;
      // walkDir is relative to facing (1 = forward). Multiply by facing so forward is toward the opponent.
      f.vx = f.walkDir * f.facing * speed * f.slow;
      const up = f.prev & Btn.UP ? 1 : 0;
      const down = f.prev & Btn.DOWN ? 1 : 0;
      f.vz = (up - down) * f.def.stats.walkZ;
    }
    if (opp && (f.state === 'stand' || f.state === 'walk')) {
      const toward = Math.sign(opp.x - f.x);
      if (toward) f.facing = toward as 1 | -1;
    }
  }
  // Mutual clashes are resolved once per pair; any other contact on a clashing fighter is dropped.
  const clashed = new Set<Fighter>();
  for (const c of contacts) {
    if (c.att.move?.clash && c.vic.state === 'attack' && c.vic.move?.clash) {
      if (clashed.has(c.att) || clashed.has(c.vic)) continue;
      clashed.add(c.att);
      clashed.add(c.vic);
      clashWith(w, c.att, c.vic);
      continue;
    }
    if (clashed.has(c.att) || clashed.has(c.vic)) continue;
    resolve(w, c, false);
  }

  // 3. Physics.
  for (const f of w.f) {
    if (f.surgeT > 0) f.surgeT--;
    if (f.state !== 'hit') { f.pullStop = 0; f.pullSpeed = 0; }
    const stats = f.def.stats;
    if (f.state === 'ko') {
      if (f.y > 0) f.vy -= stats.gravity;
      f.vx *= 0.86;
      f.x += f.vx;
      f.y += f.vy;
      if (f.y <= 0) { f.y = 0; f.vy = 0; f.vx *= 0.5; }
      f.z = Math.max(-DEPTH_MAX, Math.min(DEPTH_MAX, f.z + f.vz));
      continue;
    }
    if (f.state === 'air') {
      f.vy -= stats.gravity * f.grav;
      if (f.launched) f.vy = Math.max(f.vy, -14);
    }
    if (f.state === 'hit' && f.pullStop === 0) f.vx *= 0.86;
    if (f.state === 'stand' || f.state === 'walk') f.vx = f.state === 'walk' ? f.vx : 0;
    if (f.state === 'attack' && f.move) f.vx *= f.drag;
    if (f.state === 'air' && !(f.move)) f.vx *= 0.99;
    f.x += f.vx;
    if (f.pullStop > 0 && f.state === 'hit') {
      // A pulled fighter stops at its stop distance instead of sliding into the attacker.
      const a = w.f[f.pullFrom];
      if (a) {
        const d = f.x - a.x;
        if (Math.abs(d) <= f.pullStop) {
          f.x = a.x + Math.sign(d || 1) * f.pullStop;
          f.vx = 0;
        } else {
          // Hold the pull speed until the stop distance, so the victim is drawn in rather than stalling on drag.
          f.vx = -Math.sign(d) * f.pullSpeed;
        }
        const dz = f.pullZ - f.z;
        f.z += Math.sign(dz) * Math.min(Math.abs(dz), 1.5);
      }
    }
    f.y += f.vy;
    // Only airborne and attacking fighters have their own landing rule below. Anyone else sinks to the floor.
    if (f.y < 0 && f.state !== 'air' && f.state !== 'attack') { f.y = 0; f.vy = 0; }
    f.z = Math.max(-DEPTH_MAX, Math.min(DEPTH_MAX, f.z + f.vz));
    if (f.state === 'attack' && f.move && !f.move.air) f.vz = f.vz * 0.9;
    if (f.state === 'attack' && f.move && f.move.air && !(f.move.trackZ)) f.vz *= 0.9;
    if (f.y <= 0 && (f.state === 'air' || f.state === 'attack')) {
      f.y = 0;
      const landedHard = f.vy < -6;
      if (f.state === 'attack' && f.move && !f.move.air) {
        // a grounded move that somehow left the ground: keep it grounded.
        f.vy = 0;
      } else if (f.launched && !f.bounced && f.vy < -8) {
        f.vy = -f.vy * 0.32;
        f.bounced = true;
        f.clip = 'bounce';
        f.ct = 0;
        fxAt(w, f, 'dust', 0, 0);
        w.events.push({ t: 'sfx', id: 'stamp' });
      } else if (f.launched) {
        f.launched = false;
        f.vy = 0;
        f.state = 'down';
        f.timer = 14;
        f.vx *= 0.4;
        f.move = null;
        if (landedHard) fxAt(w, f, 'dust', 0, 0);
      } else if (f.move && f.move.air && f.move.landing) {
        const l = f.move.landing;
        f.move = null;
        f.state = 'land';
        f.timer = l.ticks;
        f.clip = l.clip;
        f.ct = 0;
        f.vy = 0;
        fxAt(w, f, 'step', 0, 0);
      } else {
        f.move = null;
        f.state = 'land';
        f.timer = 9;
        f.vy = 0;
        fxAt(w, f, 'step', 0, 0);
      }
    }
    if (f.state === 'land' || f.state === 'stand' || f.state === 'walk') f.vy = 0;
  }
  // 4. Keep bodies apart on the same depth lane (every pair, teammates included), then clamp to the stage.
  const live = w.f.filter(alive);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const s = live[i]!, t = live[j]!;
      const minGap = (s.def.stats.width + t.def.stats.width) / 2;
      const dz = Math.abs(s.z - t.z);
      if (dz < BODY_DEPTH && s.y <= 0 && t.y <= 0) {
        const gap = t.x - s.x;
        if (Math.abs(gap) < minGap) {
          const push = (minGap - Math.abs(gap)) / 2;
          const dir = gap >= 0 ? 1 : -1;
          s.x -= dir * push;
          t.x += dir * push;
        }
      }
    }
  }
  for (const f of w.f) f.x = Math.max(-STAGE_HALF, Math.min(STAGE_HALF, f.x));

  // 5. Timers and clips.
  for (const f of w.f) {
    if (f.state !== 'attack') advanceTimers(f);
    const clip = pickClip(f);
    if (clip !== f.clip || f.state === 'attack' && f.clip !== f.move?.clip) {
      f.clip = clip;
      f.ct = 0;
    } else f.ct++;
    if (f.state === 'attack' && f.move) f.ct = f.mt;
  }

  updateShots(w);
  updateZones(w);

  // 6. Knockouts, then round end. A round ends when a side has no fighter left, or when time runs out.
  for (const f of w.f) if (alive(f) && f.hp <= 0) knockOut(w, f);
  const aliveSide = [0, 1].map((side) => livingOf(w, side as 0 | 1).length > 0) as [boolean, boolean];
  if (!aliveSide[0] || !aliveSide[1] || w.timer <= 0) {
    let winner: 0 | 1 | null = null;
    if (!aliveSide[0] && aliveSide[1]) winner = 1;
    else if (aliveSide[0] && !aliveSide[1]) winner = 0;
    else if (aliveSide[0] && aliveSide[1]) {
      const ha = teamHp(w, 0), hb = teamHp(w, 1);
      if (ha !== hb) winner = ha > hb ? 0 : 1;
    }
    if (winner !== null) w.wins[winner]++;
    w.round++;
    const match = w.wins[0] >= ROUNDS_TO_WIN ? 0 : w.wins[1] >= ROUNDS_TO_WIN ? 1 : null;
    if (match !== null) w.matchOver = match;
    w.over = ROUND_END_TICKS;
    w.events.push({ t: 'round', winner, over: true, match });
    w.events.push({ t: 'sfx', id: 'firework.finale' });
  }
  return w.events;
}

export { TPS };
