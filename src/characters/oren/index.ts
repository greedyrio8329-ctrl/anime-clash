import type { CharacterDef } from '../../sim/types.ts';
import { commands, moves, projectiles, sequences, zones } from './moves.ts';

/** Oren Pell: the Quarrymason. Takes hits, holds the ground, and cracks the floor. */
export const oren: CharacterDef = {
  id: 'oren',
  name: 'OREN',
  fullName: 'Oren Pell',
  epithet: 'the Quarrymason',
  style: 'Stonework brawling',
  bio: 'A stone-carver turned brawler. He is the anchor of any team: he takes the hit, stays standing, and breaks the ground.',
  role: 'Anchor and armour',
  source: { title: 'Original', original: true },
  colors: { main: '#5b6470', accent: '#c98a2e', dark: '#8a3b22' },
  stats: { hp: 1100, walk: 1.25, back: 1.0, walkZ: 0.7, run: 2.6, runZ: 0.9, dash: 4, jump: 7.6, jumpX: 1.4, gravity: 0.55, weight: 1.35, width: 42, height: 104 },
  moves,
  commands,
  projectiles,
  zones,
  sequences,
  sfx: {
    'swing.light': 'stone.swing',
    'swing.heavy': 'stone.swing',
  },
  // Hard to move: stays in place when hit, and launches on him are short and low.
  reaction: { stun: 0.85, push: 0.6 },
  mechanic: {
    name: 'GRAIN',
    text: 'Blocking and taking hits fill the grain (full at 100). At full grain his next heavy stuns longer, and spends it.',
    max: 300,
    gauge: { onHit: 4, onBlock: 10, onHurt: 10, max: 100 },
    payoff: 'grain',
  },
  ai: {
    range: 110,
    aggression: 0.3,
    marks: (w, side) => w.f[side].gauge >= 100,
    pokes: [
      { input: 'LIGHT', min: 0, max: 90, w: 2 },
      { input: 'HEAVY', min: 40, max: 120, w: 3 },
      { input: 'FWD SPECIAL', min: 130, max: 240, w: 1 },
      { input: 'BACK SPECIAL', min: 0, max: 80, w: 1 },
    ],
    specials: [{ input: 'BACK SPECIAL', min: 0, max: 100, w: 1 }],
    combos: [{ need: 'ground', steps: ['LIGHT', 'HEAVY'], range: 100, w: 2 }],
  },
  guide: [
    { input: 'Z', name: 'Hammer Chop', note: 'Short, quick chop. Z into Z.' },
    { input: 'X', name: 'Chisel and Hammer', note: 'Two hits. The second pushes harder. Heavy from full grain stuns longer.' },
    { input: 'Back + C', name: 'Stone Stance', note: 'Plants his feet: hits do not stagger him for a short time.' },
    { input: 'Fwd + C', name: 'Splitter', note: 'A line of rising stone along the floor. Each rise is a hit.' },
    { input: 'Hold', name: 'Bear Hug', note: 'Throw: a slow grab that slams the opponent down.' },
    { input: 'D', name: 'FAULT LINE', note: 'Ultimate, needs a full meter. A crack runs under the opponent and erupts in sequence.' },
  ],
};
