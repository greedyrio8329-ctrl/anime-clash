import { box, hit, win } from '../../sim/hits.ts';
import type { Command, MoveDef, ProjectileDef, SequenceDef, ZoneDef } from '../../sim/types.ts';

/**
 * SUMI HAYASAKA - Eiji-ryu, a polearm style whose forms are the strokes of calligraphy.
 * Long reach and stage control. Her strokes leave INK on the floor; Thorn Script makes every pool erupt.
 */
const list: MoveDef[] = [
  {
    id: 'L1', name: 'Dot', kind: 'light', clip: 'L1', total: 20,
    hits: [win(6, 8, box(72, 92, 104, 22, 26), hit('light', 24, 'inkcut'), 'tip')],
    step: { from: 0, to: 6, speed: 3.4, stop: 104, reach: 150 }, trackZ: 1.8,
    cancel: [{ from: 9, to: 20, on: 'always', into: ['L2'] }, { from: 6, to: 20, on: 'contact', into: ['H', 'FH', 'BH', 'TH', '#special', '#super'] }],
    cues: [{ at: 4, do: 'sfx', id: 'brush.light' }],
  },
  {
    id: 'L2', name: 'Horizontal', kind: 'light', clip: 'L2', total: 25,
    hits: [win(7, 10, box(62, 90, 116, 34, 64), hit('light', 32, 'inkcut', { push: 3.6, stun: 20 }), 'tip')],
    step: { from: 0, to: 7, speed: 4, stop: 92, reach: 140 }, trackZ: 1.6,
    cancel: [{ from: 11, to: 25, on: 'always', into: ['L3'] }, { from: 7, to: 25, on: 'contact', into: ['H', 'FH', 'BH', '#special', '#super'] }],
    cues: [{ at: 5, do: 'sfx', id: 'brush.light' }],
  },
  {
    id: 'L3', name: 'Long Sweep', kind: 'light', clip: 'L3', total: 34,
    hits: [win(11, 15, box(60, 78, 124, 60, 80), hit('medium', 48, 'inkcut.big', { push: 5.8, stun: 26 }), 'tip')],
    step: { from: 1, to: 10, speed: 4, stop: 84, reach: 130 }, trackZ: 1.4,
    cancel: [{ from: 11, to: 30, on: 'contact', into: ['H', 'FH', 'BH', '#special', '#super'] }],
    cues: [{ at: 8, do: 'sfx', id: 'brush.medium' }],
  },
  {
    id: 'H', name: 'Vertical', kind: 'heavy', clip: 'H', total: 42, clash: true,
    hits: [win(15, 18, box(66, 80, 100, 136, 38), hit('heavy', 88, 'inkcut.big', { spike: true, stun: 33, push: 5 }), 'tip')],
    step: { from: 2, to: 13, speed: 3.4, stop: 80, reach: 120 }, trackZ: 1.3,
    cancel: [{ from: 15, to: 32, on: 'contact', into: ['#special', '#super'] }],
    cues: [{ at: 11, do: 'sfx', id: 'brush.heavy' }, { at: 16, do: 'hook', id: 'pool.tip' }, { at: 16, do: 'fx', id: 'ink.slam', x: 92 }, { at: 16, do: 'shake', power: 2 }],
  },
  {
    id: 'FH', name: 'Drawn Line', kind: 'heavy', clip: 'FH', total: 40, clash: true,
    motion: [{ at: 9, vx: 10.5, drag: 0.9 }], trackZ: 1.8,
    hits: [win(12, 18, box(80, 88, 120, 28, 28), hit('heavy', 70, 'inkcut.big', { launch: [9.5, 4.4], air: [9.5, 4.4], wallBounce: true }), 'tip')],
    cancel: [{ from: 12, to: 30, on: 'contact', into: ['#special', '#super'] }],
    cues: [{ at: 9, do: 'sfx', id: 'brush.heavy' }],
  },
  {
    id: 'BH', name: 'Hook', kind: 'heavy', clip: 'BH', total: 40, clash: true,
    hits: [win(10, 15, box(58, 112, 92, 134, 40), hit('heavy', 62, 'inkcut.big', { launch: [1.5, 13], air: [1.5, 11.5] }), 'tip')],
    step: { from: 1, to: 9, speed: 4, stop: 76, reach: 120 }, trackZ: 1.6,
    cancel: [{ from: 10, to: 36, on: 'hit', into: ['#chase', '#special', '#super'] }],
    cues: [{ at: 8, do: 'sfx', id: 'brush.heavy' }],
  },
  {
    id: 'AL', name: 'Peck', kind: 'light', clip: 'AL', total: 21, air: true,
    hits: [win(5, 8, box(66, 84, 100, 40, 32), hit('light', 30, 'inkcut', { air: [1.8, 4.8], stun: 22 }), 'tip')],
    trackZ: 1.8, cancel: [{ from: 6, to: 21, on: 'contact', into: ['AL2', 'AH', '#special'] }],
    cues: [{ at: 3, do: 'sfx', id: 'brush.light' }],
  },
  {
    id: 'AL2', name: 'Rising Stroke', kind: 'light', clip: 'AL2', total: 24, air: true,
    hits: [win(6, 9, box(58, 100, 100, 78, 44), hit('medium', 34, 'inkcut', { air: [1.8, 5.2], stun: 24 }), 'tip')],
    trackZ: 1.8, cancel: [{ from: 7, to: 24, on: 'contact', into: ['AH', '#special'] }],
    cues: [{ at: 4, do: 'sfx', id: 'brush.medium' }],
  },
  {
    id: 'AH', name: 'Press', kind: 'heavy', clip: 'AH', total: 34, air: true, clash: true,
    motion: [{ at: 0, grav: 0.45 }, { at: 10, grav: 1 }],
    hits: [win(10, 14, box(54, 70, 96, 116, 40), hit('heavy', 72, 'inkcut.big', { spike: true, stun: 34 }), 'tip')],
    trackZ: 1.6, cancel: [{ from: 10, to: 28, on: 'contact', into: ['#special'] }],
    cues: [{ at: 7, do: 'sfx', id: 'brush.heavy' }],
    landing: { clip: 'land', ticks: 9 },
  },
  {
    id: 'TH', name: 'Rejection Slip', kind: 'throw', clip: 'TH', total: 34,
    grab: { at: 6, range: 66, depth: 26, success: 'throw' },
    step: { from: 0, to: 6, speed: 4.4, stop: 52, reach: 94 },
    cues: [{ at: 3, do: 'sfx', id: 'brush.light' }],
  },
  {
    id: 'SN', name: 'Flying Stroke', kind: 'special', clip: 'SN', total: 44,
    cues: [
      { at: 9, do: 'sfx', id: 'brush.heavy' }, { at: 13, do: 'spawn', id: 'stroke', x: 74, y: 78 }, { at: 13, do: 'sfx', id: 'ink.cast' }, { at: 13, do: 'fx', id: 'ink.cast', x: 66, y: 84 },
    ],
    cancel: [{ from: 26, to: 44, on: 'always', into: ['#super'] }],
  },
  {
    id: 'SF', name: 'Ink Step', kind: 'special', clip: 'SF', total: 50, inv: [7, 23], clash: true,
    hits: [win(26, 30, box(46, 84, 108, 72, 56), hit('heavy', 62, 'inkcut.big', { launch: [4, 7.4], air: [4, 6.6], chip: 0.15 }), 'tip')],
    cancel: [{ from: 26, to: 42, on: 'hit', into: ['#super'] }],
    cues: [{ at: 6, do: 'fx', id: 'ink.vanish' }, { at: 6, do: 'sfx', id: 'ink.step' }, { at: 14, do: 'hook', id: 'inkstep' }, { at: 21, do: 'fx', id: 'ink.appear' }, { at: 23, do: 'sfx', id: 'brush.heavy' }],
  },
  {
    id: 'SB', name: 'Thorn Script', kind: 'special', clip: 'SB', total: 42,
    cues: [{ at: 8, do: 'sfx', id: 'charge.ink' }, { at: 14, do: 'hook', id: 'thorns' }, { at: 14, do: 'fx', id: 'ink.slam', x: 20 }, { at: 14, do: 'shake', power: 3 }],
    cancel: [{ from: 22, to: 42, on: 'always', into: ['#super'] }],
  },
  {
    id: 'SA', name: 'Falling Blot', kind: 'special', clip: 'SA', total: 70, air: true, clash: true,
    motion: [{ at: 0, vx: 0, vy: 1.6, grav: 0 }, { at: 9, vx: 1.6, vy: -14, grav: 0, drag: 1 }], trackZ: 1,
    hits: [win(9, 60, box(14, 26, 48, 88, 40), hit('heavy', 58, 'inkcut.big', { air: [3, 6], launch: [3, 7], chip: 0.15 }), 'tip')],
    cues: [{ at: 5, do: 'sfx', id: 'brush.heavy' }],
    landing: { clip: 'SAland', ticks: 22, hold: true },
  },
  {
    id: 'SU', name: 'EIGHT PRINCIPLES', kind: 'super', clip: 'SU', total: 54, cost: 100, flash: 42, inv: [0, 16],
    motion: [{ at: 8, vx: 17, drag: 0.97 }, { at: 19, drag: 0.76 }], trackZ: 4,
    hits: [win(9, 19, box(60, 88, 110, 70, 50), hit('heavy', 40, 'inkcut.big', { chip: 0.25, guard: 40, stun: 40 }), 'tip')],
    sequence: 'principles', cues: [{ at: 7, do: 'sfx', id: 'brush.heavy' }],
  },
  {
    id: 'UL', name: 'THE UNWRITTEN WORLD', kind: 'ultimate', clip: 'UL', total: 60, cost: 300, flash: 62, inv: [0, 20],
    trackZ: 5,
    hits: [win(12, 16, box(110, 70, 220, 160, 90), hit('massive', 60, 'inkcut.big', { chip: 0.25, guard: 60, stun: 50 }), 'tip')],
    sequence: 'unwritten', cues: [{ at: 9, do: 'sfx', id: 'brush.heavy' }, { at: 12, do: 'fx', id: 'ink.wave' }],
  },
];

export const moves: Record<string, MoveDef> = Object.fromEntries(list.map((m) => [m.id, m]));

export const commands: Command[] = [
  { btn: 'SUPER', dir: 'any', air: false, move: 'UL', full: true },
  { btn: 'SUPER', dir: 'any', air: false, move: 'SU' },
  { btn: 'SPECIAL', dir: 'any', air: true, move: 'SA' },
  { btn: 'SPECIAL', dir: 'fwd', air: false, move: 'SF' },
  { btn: 'SPECIAL', dir: 'back', air: false, move: 'SB' },
  { btn: 'SPECIAL', dir: 'any', air: false, move: 'SN' },
  { btn: 'THROW', dir: 'any', air: false, move: 'TH' },
  { btn: 'HEAVY', dir: 'any', air: true, move: 'AH' },
  { btn: 'HEAVY', dir: 'fwd', air: false, move: 'FH' },
  { btn: 'HEAVY', dir: 'back', air: false, move: 'BH' },
  { btn: 'HEAVY', dir: 'any', air: false, move: 'H' },
  { btn: 'LIGHT', dir: 'any', air: true, move: 'AL' },
  { btn: 'LIGHT', dir: 'any', air: false, move: 'L1' },
];

export const projectiles: Record<string, ProjectileDef> = {
  stroke: {
    id: 'stroke', sprite: 'stroke', vx: 8.4, vy: 0, grav: 0, life: 58, trackZ: 0.5, trail: 'ink', leaves: 'ink',
    box: box(0, 0, 36, 82, 30),
    hit: hit('medium', 54, 'inkcut.big', { push: 6, stun: 25, air: [4, 5], stop: 8, chip: 0.2, meter: 6 }),
  },
  /** Spikes that erupt from an ink pool: a stationary, one-hit column. */
  thorns: {
    id: 'thorns', sprite: 'thorns', vx: 0, vy: 0, grav: 0, life: 22,
    box: box(0, 62, 70, 128, 60),
    hit: hit('heavy', 60, 'inkcut.big', { launch: [2, 11], air: [2, 9], stop: 9, chip: 0.2, meter: 5 }),
  },
};

export const zones: Record<string, ZoneDef> = {
  ink: { id: 'ink', radius: 44, life: 840, max: 3, slow: 0.55 },
};

/** Eight dashes through the victim, one per stroke of the character for "eternity". */
const STROKES = [16, 30, 43, 55, 66, 76, 85, 94];

export const sequences: Record<string, SequenceDef> = {
  throw: {
    id: 'throw', len: 60,
    steps: [
      { at: 0, do: 'anim', who: 'a', clip: 'THX' }, { at: 0, do: 'anim', who: 'v', clip: 'grabbed' },
      { at: 0, do: 'move', who: 'v', x: 54, y: 4, over: 4 }, { at: 0, do: 'sfx', id: 'grab' }, { at: 0, do: 'shot', id: 'close' },
      { at: 20, do: 'hit', dmg: 30, strength: 'medium', fx: 'inkcut', stop: 4 }, { at: 20, do: 'cue', id: 'seal', who: 'v', y: 92 }, { at: 20, do: 'sfx', id: 'stamp' }, { at: 20, do: 'shake', power: 3 },
      { at: 40, do: 'hit', dmg: 64, strength: 'heavy', fx: 'sealburst', stop: 10 }, { at: 40, do: 'shake', power: 6 }, { at: 40, do: 'sfx', id: 'ink.burst' },
      { at: 41, do: 'end', launch: [9, 6] },
    ],
  },
  principles: {
    id: 'principles', len: 184,
    steps: [
      { at: 0, do: 'cue', id: 'bg.paper' }, { at: 0, do: 'shot', id: 'paper' }, { at: 0, do: 'anim', who: 'v', clip: 'hurtLoop' }, { at: 0, do: 'move', who: 'v', x: 86, y: 0, over: 5 },
      ...STROKES.flatMap((at, i): SequenceDef['steps'][number][] => [
        { at: at - 6, do: 'move', who: 'a', x: i % 2 ? 206 : -34, y: [0, 18, 0, 44, 0, 30, 0, 0][i]!, over: 1 },
        { at: at - 6, do: 'turn', who: 'a', dir: i % 2 ? -1 : 1 }, { at: at - 6, do: 'anim', who: 'a', clip: i % 2 ? 'SUb' : 'SUa' },
        { at: at - 4, do: 'move', who: 'a', x: i % 2 ? -34 : 206, y: [0, 18, 0, 44, 0, 30, 0, 0][i]!, over: 7, ease: 'out' },
        { at, do: 'cue', id: `stroke.${i}`, who: 'v' }, { at, do: 'sfx', id: 'brush.heavy' },
        { at, do: 'hit', dmg: 13, strength: 'medium', fx: 'inkcut', stop: 0 }, { at, do: 'shake', power: 3 },
      ]),
      { at: 104, do: 'move', who: 'a', x: 196, y: 0, over: 1 }, { at: 104, do: 'turn', who: 'a', dir: 1 }, { at: 104, do: 'anim', who: 'a', clip: 'SUsheath' }, { at: 104, do: 'shot', id: 'sheath' },
      { at: 140, do: 'cue', id: 'impact' }, { at: 140, do: 'cue', id: 'eternity', who: 'v', y: 70 }, { at: 140, do: 'sfx', id: 'ink.burst' }, { at: 140, do: 'shake', power: 13 },
      { at: 140, do: 'hit', dmg: 142, strength: 'massive', fx: 'sealburst', stop: 22 }, { at: 141, do: 'anim', who: 'v', clip: 'launched' },
      { at: 168, do: 'cue', id: 'bg.none' }, { at: 168, do: 'shot', id: 'none' },
      { at: 170, do: 'end', launch: [-3.5, 8] },
    ],
  },
  unwritten: {
    id: 'unwritten', len: 330,
    steps: [
      { at: 0, do: 'cue', id: 'bg.wash' }, { at: 0, do: 'shot', id: 'wash' }, { at: 0, do: 'anim', who: 'v', clip: 'hurtLoop' }, { at: 0, do: 'anim', who: 'a', clip: 'ULpaint' },
      { at: 0, do: 'move', who: 'v', x: 150, y: 0, over: 10 }, { at: 0, do: 'move', who: 'a', x: 0, y: 0, over: 10 }, { at: 4, do: 'sfx', id: 'charge.ink' },
      ...[22, 40, 58].flatMap((at): SequenceDef['steps'][number][] => [{ at, do: 'cue', id: 'ink.flourish', who: 'a' }, { at, do: 'sfx', id: 'brush.heavy' }]),
      { at: 78, do: 'shot', id: 'serpent' }, { at: 78, do: 'cue', id: 'serpent' }, { at: 78, do: 'sfx', id: 'serpent' }, { at: 78, do: 'anim', who: 'a', clip: 'ULcommand' },
      { at: 126, do: 'anim', who: 'v', clip: 'launched' },
      ...[126, 138, 150, 162, 174, 186].flatMap((at, i): SequenceDef['steps'][number][] => [
        { at, do: 'hit', dmg: 24, strength: 'medium', fx: 'inkcut.big', stop: 0 }, { at, do: 'shake', power: 5 }, { at, do: 'sfx', id: 'ink.splash' }, { at, do: 'move', who: 'v', x: 150 + (i % 2 ? 9 : -9), y: 12 + i * 15, over: 8 },
      ]),
      { at: 204, do: 'cue', id: 'hush' }, { at: 204, do: 'shot', id: 'seal' }, { at: 204, do: 'anim', who: 'a', clip: 'ULseal' },
      { at: 236, do: 'cue', id: 'impact' }, { at: 236, do: 'cue', id: 'bigseal', who: 'v', y: 70 }, { at: 236, do: 'sfx', id: 'stamp.big' }, { at: 236, do: 'shake', power: 16 },
      { at: 236, do: 'hit', dmg: 226, strength: 'massive', fx: 'sealburst', stop: 28 },
      { at: 270, do: 'shot', id: 'hero' }, { at: 296, do: 'cue', id: 'bg.none' }, { at: 296, do: 'shot', id: 'none' },
      { at: 298, do: 'end', launch: [3, 2] },
    ],
  },
};
