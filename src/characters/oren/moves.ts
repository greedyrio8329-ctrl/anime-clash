import { box, hit, win } from '../../sim/hits.ts';
import type { Command, HitWindow, MoveDef, SequenceDef } from '../../sim/types.ts';

/**
 * OREN PELL - the Quarrymason. Original fighter, batch A.
 * Slow, heavy and hard to launch. GRAIN fills while he blocks or is hit; a heavy from full grain stuns longer.
 */
const splitter: HitWindow[] = Array.from({ length: 5 }, (_, i) =>
  win(14 + i * 3, 17 + i * 3, box(64 + i * 42, 0, 34, 46, 44), hit('medium', 22, 'dust', { launch: [1.2, 6], air: [1.2, 5], stun: 24, push: 2 }), 'footR'),
);

const list: MoveDef[] = [
  {
    id: 'L1', name: 'Hammer Chop', kind: 'light', clip: 'L1', total: 16,
    hits: [win(5, 7, box(40, 96, 60, 28), hit('light', 24, 'dust'), 'handR')],
    step: { from: 0, to: 4, speed: 4, stop: 50, reach: 110 }, trackZ: 1.6,
    cancel: [{ from: 7, to: 16, on: 'always', into: ['L2'] }, { from: 5, to: 16, on: 'contact', into: ['H', 'BS', '#special'] }],
    cues: [{ at: 3, do: 'sfx', id: 'stone.swing' }],
  },
  {
    id: 'L2', name: 'Chisel Poke', kind: 'light', clip: 'L2', total: 18,
    hits: [win(5, 8, box(46, 92, 66, 26), hit('light', 26, 'dust', { push: 3.2, stun: 18 }), 'handL')],
    step: { from: 0, to: 5, speed: 4.4, stop: 54, reach: 116 }, trackZ: 1.6,
    cancel: [{ from: 8, to: 18, on: 'contact', into: ['H', 'BS', '#special'] }],
    cues: [{ at: 3, do: 'sfx', id: 'stone.tap' }],
  },
  {
    // Two hits. The second is the heavier one, and pushes harder.
    id: 'H', name: 'Chisel and Hammer', kind: 'heavy', clip: 'H', total: 48, clash: true,
    hits: [
      win(12, 14, box(40, 70, 72, 64, 40), hit('heavy', 44, 'dust', { stun: 24, push: 4 }), 'handR'),
      win(24, 28, box(44, 64, 80, 80, 44), hit('heavy', 54, 'dust', { stun: 30, push: 10 }), 'handL'),
    ],
    step: { from: 2, to: 12, speed: 3.8, stop: 58, reach: 118 }, trackZ: 1.2,
    cancel: [{ from: 14, to: 36, on: 'contact', into: ['#special'] }],
    cues: [{ at: 9, do: 'sfx', id: 'stone.swing' }, { at: 14, do: 'shake', power: 2 }, { at: 26, do: 'sfx', id: 'stone.crack' }, { at: 26, do: 'shake', power: 3 }],
  },
  {
    id: 'AL', name: 'Stomp Kick', kind: 'light', clip: 'AL', total: 22, air: true,
    hits: [win(5, 9, box(40, 60, 70, 40, 38), hit('light', 26, 'dust', { air: [2, 4], stun: 22 }), 'footR')],
    trackZ: 1.6, cancel: [{ from: 6, to: 22, on: 'contact', into: ['AH', '#special'] }],
    cues: [{ at: 3, do: 'sfx', id: 'stone.swing' }],
  },
  {
    id: 'AH', name: 'Hammer Drop', kind: 'heavy', clip: 'AH', total: 36, air: true, clash: true,
    hits: [win(11, 15, box(40, 56, 70, 80, 44), hit('heavy', 66, 'dust', { spike: true, stun: 34 }), 'handR')],
    motion: [{ at: 0, grav: 0.6 }, { at: 11, grav: 1.1 }],
    trackZ: 1.6, cancel: [{ from: 11, to: 28, on: 'contact', into: ['#special'] }],
    cues: [{ at: 9, do: 'sfx', id: 'stone.swing' }],
    landing: { clip: 'land', ticks: 12 },
  },
  {
    // Starts slower than the others, so the grab reads clearly.
    id: 'TH', name: 'Bear Hug', kind: 'throw', clip: 'TH', total: 42,
    grab: { at: 12, range: 64, depth: 26, success: 'throw' },
    step: { from: 0, to: 10, speed: 3.6, stop: 52, reach: 96 },
    cues: [{ at: 4, do: 'sfx', id: 'stone.tap' }],
  },
  {
    // Back + Special. Plants his feet: super armour for a short time. Hits still deal damage.
    id: 'BS', name: 'Stone Stance', kind: 'special', clip: 'BS', total: 56,
    armor: [4, 40, 99],
    cues: [{ at: 6, do: 'sfx', id: 'stone.plant' }, { at: 6, do: 'fx', id: 'dust', x: 0, y: 0 }],
    cancel: [{ from: 40, to: 56, on: 'always', into: ['#special'] }],
  },
  {
    // Forward + Special. Drives the hammer into the floor. Each rise is a hit along the floor, so it reads as a line.
    id: 'FS', name: 'Splitter', kind: 'special', clip: 'FS', total: 60,
    hits: splitter,
    cues: [
      { at: 10, do: 'sfx', id: 'stone.crack' }, { at: 11, do: 'shake', power: 3 },
      ...Array.from({ length: 5 }, (_, i) => ({ at: 14 + i * 3, do: 'fx' as const, id: 'dust', x: 64 + i * 42, y: 0 })),
    ],
  },
  {
    // Super: a heavy stomp that lifts the floor under the opponent. Costs a full super meter.
    id: 'SU', name: 'Quarry Stomp', kind: 'super', clip: 'SU', total: 46, cost: 100, flash: 36, inv: [0, 14],
    hits: [win(12, 16, box(24, 0, 84, 60, 60), hit('heavy', 46, 'dust', { stun: 34, push: 8, guard: 30, launch: [2, 6], air: [2, 5] }), 'footR')],
    cues: [{ at: 8, do: 'sfx', id: 'stone.slam' }, { at: 12, do: 'shake', power: 5 }, { at: 12, do: 'fx', id: 'quake', x: 40, y: 0 }],
  },
  {
    // The ultimate. Both hands slam the floor; a crack runs out under the opponent and erupts in sequence, then a rising
    // blow lifts them.
    id: 'UL', name: 'FAULT LINE', kind: 'ultimate', clip: 'UL', total: 84, cost: 300, flash: 56, inv: [0, 24],
    motion: [{ at: 8, vx: 4, drag: 0.9 }, { at: 22, drag: 0.7 }], trackZ: 3,
    hits: [
      win(18, 24, box(20, 0, 170, 40, 120), hit('heavy', 40, 'dust', { stun: 30, push: 6, guard: 40 }), 'handR'),
      ...Array.from({ length: 5 }, (_, i) =>
        win(34 + i * 6, 38 + i * 6, box(70 + i * 30, 0, 36, 90, 60), hit('heavy', 36, 'dust', { stun: 28, push: 4, guard: 30 }), 'footR')),
      win(60, 64, box(120, 0, 90, 140, 90), hit('massive', 110, 'dust', { launch: [3.2, 12], air: [3, 10], stun: 44, push: 6, guard: 60 }), 'handR'),
    ],
    cues: [
      { at: 18, do: 'sfx', id: 'stone.slam' }, { at: 18, do: 'fx', id: 'quake', x: 40, y: 0 }, { at: 18, do: 'shake', power: 8 },
      ...Array.from({ length: 5 }, (_, i) => ({ at: 34 + i * 6, do: 'sfx' as const, id: 'stone.erupt' })),
      { at: 60, do: 'sfx', id: 'stone.slam' }, { at: 60, do: 'shake', power: 12 },
    ],
  },
];

export const moves: Record<string, MoveDef> = Object.fromEntries(list.map((m) => [m.id, m]));

export const commands: Command[] = [
  { btn: 'SUPER', dir: 'any', air: false, move: 'UL', full: true },
  { btn: 'SUPER', dir: 'any', air: false, move: 'SU' },
  { btn: 'SPECIAL', dir: 'back', air: false, move: 'BS' },
  { btn: 'SPECIAL', dir: 'fwd', air: false, move: 'FS' },
  { btn: 'THROW', dir: 'any', air: false, move: 'TH' },
  { btn: 'HEAVY', dir: 'any', air: true, move: 'AH' },
  { btn: 'HEAVY', dir: 'any', air: false, move: 'H' },
  { btn: 'LIGHT', dir: 'any', air: true, move: 'AL' },
  { btn: 'LIGHT', dir: 'any', air: false, move: 'L1' },
];

export const projectiles = {};
export const zones = {};
/** Oren uses no cinematic sequences: his ultimate is a move. */
export const sequences: Record<string, SequenceDef> = {};
