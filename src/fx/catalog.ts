/**
 * Maps the effect and projectile names used by the move data onto baked fx clips. `fam` remaps the clip's
 * colour family (1 gold, 2 pink, 3 cyan). A test checks that every name the moves use resolves.
 */
export interface FxEntry {
  clip: string;
  fam?: number;
  scale?: number;
  loop?: boolean;
}

export const FX: Record<string, FxEntry> = {
  spark: { clip: 'spark' },
  'burst.gold': { clip: 'burst', fam: 1 },
  'burst.pink': { clip: 'burst', fam: 2 },
  'burst.cyan': { clip: 'burst', fam: 3 },
  'dust.slam': { clip: 'dust', scale: 1.4 },
  dust: { clip: 'dust' },
  step: { clip: 'step' },
  snap: { clip: 'spark', scale: 0.8 },
  wheel: { clip: 'ring', scale: 0.6 },
  ring: { clip: 'ring' },
  jet: { clip: 'jet' },
  muzzle: { clip: 'muzzle' },
  guard: { clip: 'guard' },
  parry: { clip: 'parry' },
  clash: { clip: 'clash' },
  smoke: { clip: 'smoke' },
  fuse: { clip: 'fuse', loop: true },
  shellburst: { clip: 'shellburst' },
  inkcut: { clip: 'inkcut' },
  'inkcut.big': { clip: 'inkcut', scale: 1.5 },
  'ink.cast': { clip: 'inkburst', scale: 0.7 },
  'ink.slam': { clip: 'inkslam' },
  'ink.appear': { clip: 'poolborn' },
  'ink.vanish': { clip: 'vanish' },
  'ink.wave': { clip: 'inkwave' },
  ink: { clip: 'inkcut', scale: 0.5 },
  poolborn: { clip: 'poolborn' },
  pool: { clip: 'pool', loop: true },
  thorns: { clip: 'thorns' },
  sealburst: { clip: 'seal' },
  seal: { clip: 'seal' },
  stroke: { clip: 'stroke', loop: true },
  shell: { clip: 'shell', loop: true },
  // Batch A (Ondine, Oren). These reuse shared drawings in another colour family; they are not bespoke art yet.
  quake: { clip: 'quake' },
  rope: { clip: 'jet', fam: 3, scale: 0.7 },
};
