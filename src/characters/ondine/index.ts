import type { CharacterDef } from '../../sim/types.ts';
import { commands, moves, projectiles, sequences, zones } from './moves.ts';

/** Ondine Marr: the Undertow. Pulls opponents in with a boathook and a sea-glass rope; full tide surges. */
export const ondine: CharacterDef = {
  id: 'ondine',
  name: 'ONDINE',
  fullName: 'Ondine Marr',
  epithet: 'the Undertow',
  style: 'Tidewater hook-work',
  bio: 'A ferry pilot from a tidal town. She never chases an opponent: she reels them in, then strikes.',
  role: 'Pull and control',
  source: { title: 'Original', original: true },
  colors: { main: '#1b2a4a', accent: '#8fd8d0', dark: '#c9d3dc' },
  stats: { hp: 960, walk: 1.8, back: 1.35, walkZ: 0.9, run: 3.6, runZ: 1.1, dash: 5.4, jump: 9, jumpX: 2, gravity: 0.5, weight: 1.15, width: 30, height: 120 },
  moves,
  commands,
  projectiles,
  zones,
  sequences,
  sfx: {
    'swing.light': 'hook.swing',
    'swing.heavy': 'tide.swing',
  },
  // Tall and light on her feet: slides further than most when pulled or pushed, but launches arc lower.
  reaction: { stun: 1, push: 1.2 },
  mechanic: {
    name: 'TIDE',
    text: 'Landed hits fill the tide (full at 100). A special at full tide is a surge: a stronger pull, +20% damage, and the tide is spent.',
    max: 300,
    gauge: { onHit: 12, onBlock: 4, onHurt: 8, max: 100 },
    payoff: 'surge',
  },
  ai: {
    range: 150,
    aggression: 0.4,
    marks: (w, side) => w.f[1 - side].y <= 0 && w.f[1 - side].state !== 'ko',
    pokes: [
      { input: 'LIGHT', min: 0, max: 110, w: 3 },
      { input: 'HEAVY', min: 60, max: 130, w: 2 },
      { input: 'BACK SPECIAL', min: 100, max: 200, w: 3, when: 'marks' },
      { input: 'FWD SPECIAL', min: 150, max: 240, w: 1 },
    ],
    specials: [{ input: 'BACK SPECIAL', min: 90, max: 200, w: 1 }],
    combos: [{ need: 'ground', steps: ['LIGHT', 'LIGHT', 'HEAVY'], range: 110, w: 2 }],
  },
  guide: [
    { input: 'Z', name: 'Hook Jab', note: 'Short, fast jab. Z into Z.' },
    { input: 'X', name: 'Boathook Sweep', note: 'Overhead sweep. Fills the tide on a hit.' },
    { input: 'Back + C', name: 'Undertow', note: 'Hooks a grounded opponent in toward her.' },
    { input: 'Fwd + C', name: 'Line Cast', note: 'Throws the rope forward. It leaves a zone that slows the floor.' },
    { input: 'Hold', name: 'Haul', note: 'Throw: hauls the opponent into her range.' },
    { input: 'D', name: 'TIDAL HAUL', note: 'Ultimate, needs a full meter. Drags every grounded opponent in front of her, then strikes.' },
  ],
};
