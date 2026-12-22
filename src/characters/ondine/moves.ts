import { box, hit, win } from '../../sim/hits.ts';
import type { Command, MoveDef, ProjectileDef, SequenceDef, ZoneDef } from '../../sim/types.ts';

/**
 * ONDINE MARR - the Undertow. Original fighter, batch A.
 * Pulls the opponent into range (TIDE). Full tide turns a special into a surge: a stronger pull, more damage.
 */
const list: MoveDef[] = [
  {
    id: 'L1', name: 'Hook Jab', kind: 'light', clip: 'L1', total: 15,
    hits: [win(4, 6, box(40, 100, 58, 24), hit('light', 22, 'spark'), 'handR')],
    step: { from: 0, to: 4, speed: 5, stop: 56, reach: 118 }, trackZ: 2,
    cancel: [
      { from: 6, to: 15, on: 'always', into: ['L2'] },
      { from: 4, to: 15, on: 'contact', into: ['H', 'SB', 'SF', '#special', '#super'] },
    ],
    cues: [{ at: 2, do: 'sfx', id: 'hook.swing' }],
  },
  {
    id: 'L2', name: 'Gaff Chop', kind: 'light', clip: 'L2', total: 20,
    hits: [win(5, 8, box(44, 96, 66, 30), hit('light', 25, 'spark', { push: 3.2, stun: 18 }), 'handL')],
    step: { from: 0, to: 5, speed: 5.6, stop: 60, reach: 120 }, trackZ: 2,
    cancel: [{ from: 8, to: 20, on: 'contact', into: ['H', 'SB', '#special'] }],
    cues: [{ at: 3, do: 'sfx', id: 'swing.light' }],
  },
  {
    id: 'H', name: 'Boathook Sweep', kind: 'heavy', clip: 'H', total: 40, clash: true,
    hits: [win(14, 18, box(40, 70, 80, 70, 40), hit('heavy', 66, 'burst.cyan', { stun: 30, push: 5, tag: 'tide' }), 'handR')],
    step: { from: 2, to: 12, speed: 4.6, stop: 60, reach: 120 }, trackZ: 1.6,
    cancel: [{ from: 14, to: 30, on: 'contact', into: ['#special'] }],
    cues: [{ at: 9, do: 'sfx', id: 'swing.heavy' }, { at: 17, do: 'fx', id: 'dust.slam', x: 52 }, { at: 17, do: 'shake', power: 2 }],
  },
  {
    id: 'AL', name: 'Gaff Kick', kind: 'light', clip: 'AL', total: 20, air: true,
    hits: [win(4, 8, box(40, 64, 70, 40, 36), hit('light', 26, 'spark', { air: [2, 4], stun: 22 }), 'footR')],
    trackZ: 2, cancel: [{ from: 5, to: 20, on: 'contact', into: ['AH', '#special'] }],
    cues: [{ at: 2, do: 'sfx', id: 'swing.light' }],
  },
  {
    id: 'AH', name: 'Drop Hook', kind: 'heavy', clip: 'AH', total: 32, air: true, clash: true,
    hits: [win(9, 13, box(40, 60, 68, 80, 40), hit('heavy', 62, 'burst.cyan', { spike: true, stun: 32, tag: 'tide' }), 'handR')],
    motion: [{ at: 0, grav: 0.5 }, { at: 9, grav: 1 }],
    trackZ: 2, cancel: [{ from: 9, to: 26, on: 'contact', into: ['#special'] }],
    cues: [{ at: 7, do: 'sfx', id: 'swing.heavy' }],
    landing: { clip: 'land', ticks: 9 },
  },
  {
    id: 'TH', name: 'Haul', kind: 'throw', clip: 'TH', total: 34,
    grab: { at: 6, range: 64, depth: 26, success: 'throw' },
    step: { from: 0, to: 6, speed: 5, stop: 50, reach: 92 },
    cues: [{ at: 3, do: 'sfx', id: 'rope.creak' }],
  },
  {
    // Back + Special. The hook draws a grounded opponent in over a short distance. Full tide: a surge pull.
    id: 'SB', name: 'Undertow', kind: 'special', clip: 'SB', total: 44,
    hits: [win(10, 15, box(20, 70, 150, 80, 70), hit('light', 22, 'burst.cyan', { pull: { speed: 9, stop: 40 }, stun: 36, push: 0, guard: 6, tag: 'tide' }), 'hook')],
    cues: [{ at: 6, do: 'sfx', id: 'rope.snap' }, { at: 10, do: 'fx', id: 'step', socket: 'hook' }, { at: 11, do: 'sfx', id: 'tide.pull' }],
    cancel: [{ from: 16, to: 44, on: 'always', into: ['#super'] }],
  },
  {
    // Forward + Special. Throws the rope forward: a hit at range, then a sea-glass rope zone that slows the floor.
    id: 'SF', name: 'Line Cast', kind: 'special', clip: 'SF', total: 46,
    cues: [{ at: 8, do: 'sfx', id: 'rope.cast' }, { at: 10, do: 'spawn', id: 'line', x: 22, y: 74 }],
    cancel: [{ from: 22, to: 46, on: 'always', into: ['#super'] }],
  },
  {
    // Super: a quick rush and a pull that drags the opponent into the follow-up. Costs a full super meter.
    id: 'SU', name: 'Riptide', kind: 'super', clip: 'SU', total: 40, cost: 100, flash: 36, inv: [0, 12],
    motion: [{ at: 5, vx: 7, drag: 0.96 }, { at: 14, drag: 0.8 }],
    hits: [win(8, 16, box(30, 70, 110, 80, 50), hit('heavy', 44, 'burst.cyan', { pull: { speed: 9, stop: 36 }, stun: 38, guard: 30, tag: 'tide' }), 'handR')],
    cues: [{ at: 5, do: 'sfx', id: 'tide.rise' }, { at: 9, do: 'sfx', id: 'tide.pull' }],
  },
  {
    // The ultimate. A wide haul pulls every grounded opponent in front of her into one point; then a rising strike.
    id: 'UL', name: 'TIDAL HAUL', kind: 'ultimate', clip: 'UL', total: 72, cost: 300, flash: 56, inv: [0, 20],
    motion: [{ at: 6, vx: 6, drag: 0.9 }, { at: 18, drag: 0.7 }], trackZ: 4,
    hits: [
      win(16, 24, box(0, 0, 300, 130, 130), hit('heavy', 30, 'burst.cyan', { pull: { speed: 14, stop: 42 }, stun: 44, guard: 40, tag: 'tide' }), 'handR'),
      win(34, 40, box(20, 60, 290, 100, 60), hit('massive', 92, 'burst.cyan', { launch: [1.6, 14], air: [1.6, 12], stun: 50, guard: 60, tag: 'tide' }), 'handR'),
    ],
    cues: [
      { at: 6, do: 'sfx', id: 'tide.rise' }, { at: 6, do: 'fx', id: 'ring', socket: 'hook' },
      { at: 16, do: 'sfx', id: 'tide.pull' }, { at: 16, do: 'shake', power: 4 },
      { at: 34, do: 'sfx', id: 'tide.crash' }, { at: 34, do: 'shake', power: 10 }, { at: 34, do: 'fx', id: 'burst.cyan', x: 60, y: 60 },
    ],
  },
];

export const moves: Record<string, MoveDef> = Object.fromEntries(list.map((m) => [m.id, m]));

export const commands: Command[] = [
  { btn: 'SUPER', dir: 'any', air: false, move: 'UL', full: true },
  { btn: 'SUPER', dir: 'any', air: false, move: 'SU' },
  { btn: 'SPECIAL', dir: 'back', air: false, move: 'SB' },
  { btn: 'SPECIAL', dir: 'fwd', air: false, move: 'SF' },
  { btn: 'THROW', dir: 'any', air: false, move: 'TH' },
  { btn: 'HEAVY', dir: 'any', air: true, move: 'AH' },
  { btn: 'HEAVY', dir: 'any', air: false, move: 'H' },
  { btn: 'LIGHT', dir: 'any', air: true, move: 'AL' },
  { btn: 'LIGHT', dir: 'any', air: false, move: 'L1' },
];

/** The rope cast: flies forward and leaves a zone where it lands. */
export const projectiles: Record<string, ProjectileDef> = {
  line: {
    id: 'line', sprite: 'rope', vx: 9, vy: 1, grav: 0.05, life: 40, trackZ: 0.6, trail: 'rope',
    box: box(0, 0, 26, 26, 24),
    hit: hit('light', 18, 'burst.cyan', { stun: 20, push: 4, tag: 'tide' }),
    leaves: 'rope',
  },
};

/** Sea-glass rope zone: grounded opponents inside it move at 55% speed. Only Ondine's zone, so it is the default. */
export const zones: Record<string, ZoneDef> = {
  rope: { id: 'rope', radius: 44, life: 300, max: 2, slow: 0.55 },
};

/** Ondine uses no cinematic sequences: her ultimate is a move, so nothing here is unused. */
export const sequences: Record<string, SequenceDef> = {};
