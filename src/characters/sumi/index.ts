import type { CharacterDef } from '../../sim/types.ts';
import { commands, moves, projectiles, sequences, zones } from './moves.ts';

/** Sumi Hayasaka: long reach and stage control. Her strokes leave ink pools; Thorn Script makes them erupt. */
export const sumi: CharacterDef = {
  id: 'sumi',
  name: 'SUMI',
  fullName: 'Sumi Hayasaka',
  epithet: 'the Brush of Eight Principles',
  style: 'Eiji-ryu (calligraphy polearm)',
  bio: 'A calligrapher whose spear-length brush writes on the floor. Every stroke is a trap that stays.',
  role: 'Reach and zone control',
  source: { title: 'Original', original: true },
  colors: { main: '#2b3f8f', accent: '#f0f4ff', dark: '#0d1024' },
  stats: { hp: 1000, walk: 1.6, back: 1.25, walkZ: 0.8, run: 3.0, runZ: 1, dash: 5, jump: 9.0, jumpX: 1.8, gravity: 0.5, weight: 1.1, width: 34, height: 116 },
  moves,
  commands,
  projectiles,
  zones,
  sequences,
  sfx: {
    'swing.light': 'brush.flick',
    'swing.medium': 'brush.flick',
    'swing.heavy': 'brush.slam',
  },
  // Ink tangles her opponents: they stay stunned longer, but are not thrown far.
  reaction: { stun: 1.15, push: 0.85 },
  mechanic: { name: 'INK', text: 'Strokes leave ink pools that slow the opponent. Thorn Script (back special) makes every pool erupt.', max: 300 },
  ai: {
    range: 150,
    aggression: 0.45,
    marks: (w, side) => w.zones.some((z) => z.owner === side),
    pokes: [
      { input: 'LIGHT', min: 80, max: 170, w: 3 },
      { input: 'HEAVY', min: 100, max: 180, w: 2 },
      { input: 'FWD SPECIAL', min: 60, max: 140, w: 1 },
      { input: 'BACK SPECIAL', min: 0, max: 90, w: 1, when: 'marks' },
    ],
    specials: [{ input: 'SPECIAL', min: 150, max: 260, w: 1 }],
    combos: [{ need: 'ground', steps: ['LIGHT', 'LIGHT', 'HEAVY'], range: 130, w: 2 }],
  },
  guide: [
    { input: 'Z', name: 'Dot', note: 'Long-reach poke. L1 into L2 into L3.' },
    { input: 'X', name: 'Vertical', note: 'Heavy downstroke. Places a pool at the tip.' },
    { input: 'Fwd + C', name: 'Ink Step', note: 'Blinks through the opponent. Invulnerable on the way.' },
    { input: 'Back + C', name: 'Thorn Script', note: 'Every pool erupts into thorns.' },
    { input: 'C', name: 'Flying Stroke', note: 'Throws a stroke of ink across the stage.' },
    { input: 'D', name: 'Eight Principles', note: 'Super: a dashing run through the opponent.' },
  ],
};
