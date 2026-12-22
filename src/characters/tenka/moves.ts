import { box, hit, win } from '../../sim/hits.ts';
import type { Command, MoveDef, ProjectileDef, SequenceDef, ZoneDef } from '../../sim/types.ts';

/**
 * TENKA TAMAYA - Hanabi-ken ("firework fist").
 * Close-range pressure. Heavies and shells stick FUSES on the opponent; Detonate sets them all off.
 */
const list: MoveDef[] = [
  {
    id: 'L1', name: 'Spark Jab', kind: 'light', clip: 'L1', total: 17,
    hits: [win(4, 6, box(46, 104, 64, 26), hit('light', 26, 'spark'), 'handL')],
    step: { from: 0, to: 5, speed: 6, stop: 62, reach: 130 }, trackZ: 2.6,
    cancel: [{ from: 6, to: 17, on: 'always', into: ['L2'] }, { from: 4, to: 17, on: 'contact', into: ['H', 'FH', 'BH', 'TH', '#special', '#super'] }],
    cues: [{ at: 2, do: 'sfx', id: 'swing.light' }],
  },
  {
    id: 'L2', name: 'Cross Flint', kind: 'light', clip: 'L2', total: 20,
    hits: [win(5, 7, box(50, 100, 68, 28), hit('light', 32, 'spark', { push: 3.8, stun: 19 }), 'handR')],
    step: { from: 0, to: 6, speed: 6.4, stop: 62, reach: 120 }, trackZ: 2.2,
    cancel: [{ from: 8, to: 20, on: 'always', into: ['L3'] }, { from: 5, to: 20, on: 'contact', into: ['H', 'FH', 'BH', '#special', '#super'] }],
    cues: [{ at: 3, do: 'sfx', id: 'swing.light' }],
  },
  {
    id: 'L3', name: 'Pinwheel', kind: 'light', clip: 'L3', total: 30,
    hits: [win(9, 12, box(54, 92, 78, 34, 42), hit('medium', 50, 'burst.pink', { push: 5.4, stun: 25 }), 'footR')],
    step: { from: 1, to: 9, speed: 6, stop: 70, reach: 125 }, trackZ: 2,
    cancel: [{ from: 9, to: 26, on: 'contact', into: ['H', 'FH', 'BH', '#special', '#super'] }],
    cues: [{ at: 6, do: 'sfx', id: 'swing.medium' }],
  },
  {
    id: 'H', name: 'Taiko Breaker', kind: 'heavy', clip: 'H', total: 38, clash: true,
    hits: [win(13, 16, box(48, 74, 72, 104, 42), hit('heavy', 84, 'burst.gold', { spike: true, tag: 'fuse', stun: 32, push: 5 }), 'handR')],
    step: { from: 2, to: 12, speed: 5, stop: 58, reach: 120 }, trackZ: 1.6,
    cancel: [{ from: 13, to: 28, on: 'contact', into: ['#special', '#super'] }],
    cues: [{ at: 9, do: 'sfx', id: 'swing.heavy' }, { at: 14, do: 'fx', id: 'dust.slam', x: 58 }, { at: 14, do: 'shake', power: 2 }],
  },
  {
    id: 'FH', name: 'Rocket Kick', kind: 'heavy', clip: 'FH', total: 38, clash: true,
    motion: [{ at: 7, vx: 11, drag: 0.96 }, { at: 21, drag: 0.8 }],
    hits: [win(11, 19, box(52, 86, 76, 36, 36), hit('heavy', 74, 'burst.gold', { push: 11, launch: [9.5, 4.6], air: [10, 4.4], wallBounce: true, tag: 'fuse' }), 'footR')],
    trackZ: 2.4,
    cancel: [{ from: 11, to: 28, on: 'contact', into: ['#special', '#super'] }],
    cues: [{ at: 6, do: 'sfx', id: 'rocket' }, { at: 7, do: 'fx', id: 'jet', socket: 'shell' }],
  },
  {
    id: 'BH', name: 'Skyrocket', kind: 'heavy', clip: 'BH', total: 38, clash: true,
    motion: [{ at: 8, vx: 3.4 }],
    hits: [win(9, 14, box(38, 112, 58, 120, 38), hit('heavy', 66, 'burst.cyan', { launch: [1.7, 13.2], air: [1.7, 11.5] }), 'handR')],
    step: { from: 1, to: 8, speed: 5, stop: 52, reach: 110 }, trackZ: 2,
    cancel: [{ from: 9, to: 34, on: 'hit', into: ['#chase', '#special', '#super'] }],
    cues: [{ at: 7, do: 'sfx', id: 'swing.heavy' }, { at: 8, do: 'fx', id: 'dust.slam', x: 20 }],
  },
  {
    id: 'AL', name: 'Roman Kick', kind: 'light', clip: 'AL', total: 20, air: true,
    hits: [win(4, 8, box(44, 70, 72, 44, 38), hit('light', 32, 'spark', { air: [2.2, 4.6], stun: 22 }), 'footR')],
    trackZ: 2, cancel: [{ from: 5, to: 20, on: 'contact', into: ['AL2', 'AH', '#special'] }],
    cues: [{ at: 2, do: 'sfx', id: 'swing.light' }],
  },
  {
    id: 'AL2', name: 'Whirl Knuckle', kind: 'light', clip: 'AL2', total: 22, air: true,
    hits: [win(5, 8, box(44, 98, 72, 40, 40), hit('medium', 36, 'burst.pink', { air: [2.2, 5], stun: 24 }), 'handR')],
    trackZ: 2, cancel: [{ from: 6, to: 22, on: 'contact', into: ['AH', '#special'] }],
    cues: [{ at: 3, do: 'sfx', id: 'swing.medium' }],
  },
  {
    id: 'AH', name: 'Meteor Axe', kind: 'heavy', clip: 'AH', total: 32, air: true, clash: true,
    hits: [win(9, 13, box(42, 66, 70, 92, 40), hit('heavy', 74, 'burst.gold', { spike: true, stun: 34, tag: 'fuse' }), 'footR')],
    motion: [{ at: 0, grav: 0.45 }, { at: 9, grav: 1 }],
    trackZ: 2, cancel: [{ from: 9, to: 26, on: 'contact', into: ['#special'] }],
    cues: [{ at: 7, do: 'sfx', id: 'swing.heavy' }],
    landing: { clip: 'land', ticks: 9 },
  },
  {
    id: 'TH', name: 'Shell Game', kind: 'throw', clip: 'TH', total: 32,
    grab: { at: 5, range: 60, depth: 26, success: 'throw' },
    step: { from: 0, to: 5, speed: 5, stop: 48, reach: 92 },
    cues: [{ at: 3, do: 'sfx', id: 'swing.light' }],
  },
  {
    id: 'SN', name: 'Star Shell', kind: 'special', clip: 'SN', total: 42,
    cues: [
      { at: 8, do: 'sfx', id: 'fuse' }, { at: 14, do: 'sfx', id: 'mortar' }, { at: 14, do: 'fx', id: 'muzzle', socket: 'muzzleR' },
      { at: 14, do: 'spawn', id: 'shell', x: 34, y: 116 }, { at: 14, do: 'shake', power: 1.5 },
    ],
    cancel: [{ from: 24, to: 42, on: 'always', into: ['#super'] }],
  },
  {
    id: 'SF', name: 'Catherine Wheel', kind: 'special', clip: 'SF', total: 48, clash: true,
    motion: [{ at: 6, vx: 6.2, drag: 1 }, { at: 27, drag: 0.84 }], trackZ: 1.8,
    hits: [
      win(8, 11, box(40, 74, 88, 74, 46), hit('light', 24, 'burst.pink', { push: 5.6, stun: 22, air: [5, 4], chip: 0.15 }), 'footR'),
      win(15, 18, box(40, 74, 88, 74, 46), hit('light', 24, 'burst.cyan', { push: 5.6, stun: 22, air: [5, 4], chip: 0.15 }), 'footL'),
      win(22, 26, box(42, 80, 92, 84, 46), hit('heavy', 44, 'burst.gold', { launch: [3.6, 9.6], air: [3.6, 8.4], chip: 0.15, tag: 'fuse' }), 'footR'),
    ],
    cancel: [{ from: 22, to: 40, on: 'hit', into: ['#super'] }],
    cues: [{ at: 6, do: 'sfx', id: 'wheel' }, { at: 7, do: 'fx', id: 'wheel' }, { at: 14, do: 'fx', id: 'wheel' }, { at: 21, do: 'fx', id: 'wheel' }],
  },
  {
    id: 'SB', name: 'Detonate', kind: 'special', clip: 'SB', total: 34,
    hits: [win(12, 14, box(40, 106, 44, 44, 34), hit('light', 18, 'spark', { push: 6 }), 'handR')],
    cues: [{ at: 12, do: 'sfx', id: 'snap' }, { at: 12, do: 'fx', id: 'snap', socket: 'handR' }, { at: 13, do: 'hook', id: 'detonate' }],
    cancel: [{ from: 16, to: 34, on: 'always', into: ['#super'] }],
  },
  {
    id: 'SA', name: 'Comet Dive', kind: 'special', clip: 'SA', total: 70, air: true, clash: true,
    motion: [{ at: 0, vx: 0, vy: 2, grav: 0 }, { at: 9, vx: 8.6, vy: -12, grav: 0, drag: 1 }], trackZ: 1.6,
    hits: [win(9, 60, box(26, 42, 56, 66, 40), hit('heavy', 56, 'burst.gold', { air: [5, 5], launch: [5, 7], tag: 'fuse', chip: 0.15 }), 'footR')],
    cues: [{ at: 7, do: 'sfx', id: 'rocket' }, { at: 9, do: 'fx', id: 'jet', socket: 'shell' }],
    landing: { clip: 'SAland', ticks: 20, hold: true },
  },
  {
    id: 'SU', name: 'STAR MINE', kind: 'super', clip: 'SU', total: 52, cost: 100, flash: 42, inv: [0, 14], clash: false,
    motion: [{ at: 6, vx: 15, drag: 0.97 }, { at: 18, drag: 0.78 }], trackZ: 4,
    hits: [win(8, 18, box(44, 90, 78, 70, 50), hit('heavy', 40, 'burst.gold', { chip: 0.25, guard: 40, stun: 40 }), 'handR')],
    sequence: 'starmine', cues: [{ at: 6, do: 'sfx', id: 'rocket' }, { at: 6, do: 'fx', id: 'jet', socket: 'shell' }],
  },
  {
    id: 'UL', name: 'THOUSAND-BLOOM FINALE', kind: 'ultimate', clip: 'UL', total: 58, cost: 300, flash: 62, inv: [0, 18],
    motion: [{ at: 8, vx: 16, drag: 0.97 }, { at: 21, drag: 0.76 }], trackZ: 5,
    hits: [win(10, 21, box(42, 100, 80, 110, 56), hit('massive', 60, 'burst.gold', { chip: 0.25, guard: 60, stun: 50 }), 'handR')],
    sequence: 'finale', cues: [{ at: 8, do: 'sfx', id: 'rocket' }, { at: 8, do: 'fx', id: 'jet', socket: 'shell' }],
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
  shell: {
    id: 'shell', sprite: 'shell', vx: 8.2, vy: 4.4, grav: 0.27, life: 90, trackZ: 0.8, trail: 'fuse',
    box: box(0, 0, 22, 22, 26),
    hit: hit('heavy', 58, 'burst.pink', { launch: [3.4, 6.2], air: [3.6, 6], tag: 'fuse', stop: 8, chip: 0.2, meter: 6 }),
    blast: { box: box(0, 14, 92, 92, 64), fx: 'shellburst' },
  },
};

const flurry = (start: number, count: number, gap: number, dmg: number): SequenceDef['steps'][number][] => {
  const colours = ['burst.pink', 'burst.gold', 'burst.cyan'];
  return Array.from({ length: count }, (_, i) => {
    const at = Math.round(start + i * gap);
    return [
      { at, do: 'hit', dmg, strength: 'light', fx: colours[i % 3]!, stop: 0 } as const,
      { at, do: 'move', who: 'v', x: 64 + i * 1.8, y: (i % 2) * 3, over: 2 } as const,
      { at, do: 'move', who: 'a', x: i * 1.8, y: 0, over: 2 } as const,
    ];
  }).flat();
};

export const zones: Record<string, ZoneDef> = {};

export const sequences: Record<string, SequenceDef> = {
  throw: {
    id: 'throw', len: 58,
    steps: [
      { at: 0, do: 'anim', who: 'a', clip: 'THX' }, { at: 0, do: 'anim', who: 'v', clip: 'grabbed' },
      { at: 0, do: 'move', who: 'v', x: 46, y: 6, over: 4 }, { at: 0, do: 'sfx', id: 'grab' }, { at: 0, do: 'shot', id: 'close' },
      { at: 14, do: 'hit', dmg: 24, strength: 'medium', fx: 'spark', stop: 6 }, { at: 14, do: 'sfx', id: 'hit.heavy' },
      { at: 24, do: 'hook', id: 'fuse' }, { at: 24, do: 'sfx', id: 'fuse' },
      { at: 36, do: 'hit', dmg: 72, strength: 'heavy', fx: 'burst.gold', stop: 10 }, { at: 36, do: 'cue', id: 'shellburst', who: 'v', y: 70 }, { at: 36, do: 'shake', power: 6 },
      { at: 37, do: 'end', launch: [8.5, 7] },
    ],
  },
  starmine: {
    id: 'starmine', len: 176,
    steps: [
      { at: 0, do: 'shot', id: 'rush' }, { at: 0, do: 'cue', id: 'bg.starmine' },
      { at: 0, do: 'anim', who: 'a', clip: 'SUx' }, { at: 0, do: 'anim', who: 'v', clip: 'hurtLoop' },
      { at: 0, do: 'move', who: 'v', x: 64, y: 0, over: 5 }, { at: 4, do: 'sfx', id: 'barrage' },
      ...flurry(6, 18, 4.4, 9),
      { at: 88, do: 'anim', who: 'a', clip: 'SUwind' }, { at: 88, do: 'shot', id: 'windup' }, { at: 88, do: 'sfx', id: 'charge' }, { at: 90, do: 'cue', id: 'charge', who: 'a' },
      { at: 114, do: 'anim', who: 'a', clip: 'SUend' }, { at: 118, do: 'cue', id: 'impact' },
      { at: 118, do: 'hit', dmg: 90, strength: 'massive', fx: 'burst.gold', stop: 20 }, { at: 118, do: 'shot', id: 'impact' }, { at: 118, do: 'shake', power: 12 },
      { at: 119, do: 'anim', who: 'v', clip: 'launched' }, { at: 119, do: 'move', who: 'v', x: 150, y: 170, over: 26, ease: 'out' },
      { at: 138, do: 'cue', id: 'skyburst', who: 'v', y: 60 }, { at: 138, do: 'sfx', id: 'firework.big' }, { at: 138, do: 'hit', dmg: 46, strength: 'heavy', fx: 'burst.pink', stop: 8 }, { at: 138, do: 'shake', power: 8 },
      { at: 164, do: 'cue', id: 'bg.none' }, { at: 164, do: 'shot', id: 'none' },
      { at: 166, do: 'end', launch: [3, 1] },
    ],
  },
  finale: {
    id: 'finale', len: 330,
    steps: [
      { at: 0, do: 'shot', id: 'impact' }, { at: 0, do: 'cue', id: 'impact' }, { at: 0, do: 'anim', who: 'a', clip: 'ULkick' }, { at: 0, do: 'anim', who: 'v', clip: 'launched' },
      { at: 0, do: 'move', who: 'v', x: 52, y: 10, over: 3 },
      { at: 10, do: 'hit', dmg: 46, strength: 'heavy', fx: 'burst.gold', stop: 14 }, { at: 10, do: 'shake', power: 10 }, { at: 10, do: 'sfx', id: 'launch' },
      { at: 11, do: 'move', who: 'v', x: 60, y: 620, over: 44, ease: 'in' }, { at: 12, do: 'shot', id: 'skyward' }, { at: 14, do: 'sfx', id: 'whistle' }, { at: 14, do: 'cue', id: 'riser', who: 'v' },
      { at: 58, do: 'cue', id: 'bg.nightsky' }, { at: 58, do: 'shot', id: 'loader' }, { at: 58, do: 'anim', who: 'a', clip: 'ULload' }, { at: 60, do: 'sfx', id: 'charge' }, { at: 62, do: 'cue', id: 'charge', who: 'a' },
      { at: 104, do: 'anim', who: 'a', clip: 'ULfire' }, { at: 110, do: 'sfx', id: 'mortar.big' }, { at: 110, do: 'cue', id: 'salvo', who: 'a' }, { at: 110, do: 'shake', power: 9 },
      { at: 126, do: 'shot', id: 'sky' }, { at: 126, do: 'move', who: 'v', x: 60, y: 620, over: 1 },
      ...[132, 141, 149, 156, 162, 167, 171, 175, 178, 181, 184].flatMap((at, i): SequenceDef['steps'][number][] => [
        { at, do: 'cue', id: `bloom.${i % 4}`, who: 'v', x: [-70, 60, -30, 88, -96, 20, 70, -52, 44, -80, 6][i]!, y: [90, 40, 130, 110, 20, 150, 10, 60, 120, 100, 70][i]! },
        { at, do: 'hit', dmg: 14, strength: 'light', fx: 'spark', stop: 0 }, { at, do: 'sfx', id: 'firework.small' }, { at, do: 'shake', power: 3 },
      ]),
      { at: 196, do: 'cue', id: 'hush' }, { at: 196, do: 'sfx', id: 'whistle' },
      { at: 226, do: 'cue', id: 'impact' }, { at: 228, do: 'cue', id: 'thousandbloom', who: 'v', y: 60 }, { at: 228, do: 'sfx', id: 'firework.finale' }, { at: 228, do: 'shake', power: 16 },
      { at: 228, do: 'hit', dmg: 200, strength: 'massive', fx: 'burst.gold', stop: 26 },
      { at: 262, do: 'shot', id: 'hero' }, { at: 262, do: 'anim', who: 'a', clip: 'ULpose' }, { at: 262, do: 'move', who: 'v', x: 150, y: 420, over: 1 },
      { at: 300, do: 'cue', id: 'bg.none' }, { at: 300, do: 'shot', id: 'none' }, { at: 300, do: 'move', who: 'v', x: 130, y: 210, over: 1 },
      { at: 302, do: 'end', launch: [1.2, -9] },
    ],
  },
};
