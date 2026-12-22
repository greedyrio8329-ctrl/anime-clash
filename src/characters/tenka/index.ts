import type { CharacterDef } from '../../sim/types.ts';
import { commands, moves, projectiles, sequences, zones } from './moves.ts';

/** Tenka Tamaya: close-range pressure. Heavies and shells stick fuses on the opponent; Detonate sets them off. */
export const tenka: CharacterDef = {
  id: 'tenka',
  name: 'TENKA',
  fullName: 'Tenka Tamaya',
  epithet: 'the Firework Artisan',
  style: 'Hanabi-ken (firework fist)',
  bio: 'Trained in a festival workshop where mortars are fired by hand. Every hit leaves a fuse.',
  role: 'Close pressure',
  source: { title: 'Original', original: true },
  colors: { main: '#2fd1c4', accent: '#e8b64c', dark: '#7a1f2e' },
  stats: { hp: 1000, walk: 1.9, back: 1.45, walkZ: 0.9, run: 3.4, runZ: 1.1, dash: 5, jump: 9.4, jumpX: 2, gravity: 0.5, weight: 1, width: 34, height: 112 },
  moves,
  commands,
  projectiles,
  zones,
  sequences,
  sfx: {
    'swing.heavy': 'firework.swing',
    'rocket': 'firework.rocket',
    'fuse': 'fuse',
  },
  // Light on her feet: flies further when hit, recovers a little sooner.
  reaction: { stun: 0.9, push: 1.15 },
  mechanic: { name: 'FUSES', text: 'Heavy hits and shells stick a fuse to the opponent (max 3). Detonate (back special) sets them all off.', max: 300 },
  ai: {
    range: 70,
    aggression: 0.6,
    marks: (w, side) => w.f[1 - side].fuses > 0,
    pokes: [
      { input: 'LIGHT', min: 0, max: 110, w: 3 },
      { input: 'HEAVY', min: 40, max: 130, w: 2 },
      { input: 'FWD HEAVY', min: 90, max: 180, w: 1 },
      { input: 'SPECIAL', min: 60, max: 200, w: 1, when: 'marks' },
    ],
    specials: [{ input: 'FWD SPECIAL', min: 120, max: 240, w: 1 }],
    combos: [{ need: 'ground', steps: ['LIGHT', 'LIGHT', 'HEAVY'], range: 110, w: 2 }],
  },
  guide: [
    { input: 'Z', name: 'Spark Jab', note: 'Fast light string. L1 into L2 into L3.' },
    { input: 'X', name: 'Taiko Breaker', note: 'Heavy overhead. Places a fuse on a hit.' },
    { input: 'Fwd + X', name: 'Rocket Kick', note: 'Launches forward. Places a fuse.' },
    { input: 'C', name: 'Shell', note: 'Fires a mortar shell. Bursts on contact or the ground.' },
    { input: 'Back + C', name: 'Detonate', note: 'Sets off every fuse on the opponent.' },
    { input: 'D', name: 'Starmine', note: 'Super: a flurry, then a launching finisher.' },
  ],
};
