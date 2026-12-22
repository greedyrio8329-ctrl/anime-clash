import type Phaser from 'phaser';

/** Plain data the drawing needs. The fx layer produces these; render does not import fx. */
export interface MarkView {
  readonly kind: 'crack' | 'crater' | 'shock' | 'energy';
  readonly x: number;
  readonly z: number;
  readonly size: number;
  readonly seed: number;
  readonly side: 0 | 1;
  readonly born: number;
  readonly ttl: number;
}

export interface ParticleView {
  readonly kind: 'dust' | 'debris';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly born: number;
  readonly ttl: number;
}

/**
 * Draws the aftermath with Phaser graphics: cracks, craters, shockwave rings, energy scorches, dust puffs and
 * debris. Every shape is drawn in code, so there are no sprites to load. Each effect fades over its own
 * lifetime. Stage y is up; Phaser y is down, so a floor point is (x, 0) and a height y is drawn at -y.
 */

const CRACK_DARK = 0x1d1224;
const CRACK_EDGE = 0xffe2b0;
const CRATER_FILL = 0x17111f;
const CRATER_RIM = 0xffe6b8;
const SHOCK = 0xfff4d6;
/** Energy takes the team colours used for the ground rings (side 0 cyan, side 1 red). */
const ENERGY = [0x5ad8ff, 0xff6f6f] as const;
const DUST = 0xd8cce6;
const DEBRIS = [0xffd66b, 0x9a8fc4, 0xe8b64c] as const;

/** Small deterministic generator for a mark's outline, so it keeps its shape. */
function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Alpha for an effect of `ttl` ticks at age `age`: full, then fading over the last 35 percent. */
export function fade(age: number, ttl: number): number {
  const t = age / ttl;
  if (t <= 0.65) return 1;
  return Math.max(0, (1 - t) / 0.35);
}

export function drawAftermath(g: Phaser.GameObjects.Graphics, marks: readonly MarkView[], particles: readonly ParticleView[], now: number): void {
  for (const m of marks) drawMark(g, m, now - m.born);
  for (const p of particles) drawParticle(g, p, now - p.born);
}

function drawMark(g: Phaser.GameObjects.Graphics, m: MarkView, age: number): void {
  // Staggered shockwaves are added before they start; draw nothing until then.
  if (age < 0) return;
  if (m.kind === 'crack') drawCrack(g, m, age);
  else if (m.kind === 'crater') drawCrater(g, m, age);
  else if (m.kind === 'shock') drawShock(g, m, age);
  else drawEnergy(g, m, age);
}

function drawCrack(g: Phaser.GameObjects.Graphics, m: MarkView, age: number): void {
  const a = fade(age, m.ttl);
  const r = rand(m.seed);
  const branches = 4 + Math.floor(r() * 3);
  for (let b = 0; b < branches; b++) {
    const dir = (b / branches) * Math.PI - Math.PI * 0.05 + (r() - 0.5) * 0.4;
    let px = m.x, py = 0;
    const steps = 3 + Math.floor(r() * 3);
    // Dark body first, then a light edge on top, so the crack reads on both the light and dark stage.
    g.lineStyle(4 * m.size, CRACK_DARK, a);
    const pts: Array<[number, number]> = [[px, py]];
    for (let s = 0; s < steps; s++) {
      const len = (12 + r() * 12) * m.size;
      px += Math.cos(dir) * len * (1 + (r() - 0.5) * 0.4);
      py += Math.sin(dir) * len * 0.35 + (r() - 0.3) * 4;
      pts.push([px, py]);
    }
    for (let s = 0; s < pts.length - 1; s++) {
      g.lineBetween(pts[s]![0], pts[s]![1], pts[s + 1]![0], pts[s + 1]![1]);
    }
    g.lineStyle(1.5, CRACK_EDGE, a * 0.9);
    for (let s = 0; s < pts.length - 1; s++) {
      g.lineBetween(pts[s]![0], pts[s]![1] - 1, pts[s + 1]![0], pts[s + 1]![1] - 1);
    }
  }
}

function drawCrater(g: Phaser.GameObjects.Graphics, m: MarkView, age: number): void {
  const a = fade(age, m.ttl);
  const w = 110 * m.size;
  const h = 22 * m.size;
  g.fillStyle(CRATER_FILL, 0.7 * a);
  g.fillEllipse(m.x, 1, w, h);
  g.lineStyle(3, CRATER_RIM, 0.85 * a);
  g.strokeEllipse(m.x, 0, w + 8, h + 3);
}

function drawShock(g: Phaser.GameObjects.Graphics, m: MarkView, age: number): void {
  const t = Math.min(1, age / m.ttl);
  const rx = 30 + 240 * t * m.size;
  const ry = rx * 0.24;
  g.lineStyle(4, SHOCK, 0.95 * (1 - t));
  g.strokeEllipse(m.x, 0, rx * 2, ry * 2);
  // A fainter trailing ring, so the wave reads as a pressure front rather than a line.
  g.lineStyle(2, SHOCK, 0.4 * (1 - t));
  g.strokeEllipse(m.x, 0, (rx - 14) * 2, (ry - 3) * 2);
}

/** Lingering energy: a team-coloured glow on the ground, with wisps that rise and recycle while it lasts. */
function drawEnergy(g: Phaser.GameObjects.Graphics, m: MarkView, age: number): void {
  const a = fade(age, m.ttl);
  const color = ENERGY[m.side];
  const pulse = 0.75 + 0.25 * Math.sin(age * 0.2);
  const w = 120 * m.size * pulse;
  const h = 26 * m.size * pulse;
  g.fillStyle(color, 0.14 * a);
  g.fillEllipse(m.x, 1, w, h);
  g.lineStyle(2, color, 0.6 * a);
  g.strokeEllipse(m.x, 0, w, h);
  const r = rand(m.seed);
  const wisps = 5;
  for (let i = 0; i < wisps; i++) {
    const phase = (age / 90 + r()) % 1;
    const sx = m.x + (r() - 0.5) * 90 * m.size;
    const rise = 10 + phase * 46 * m.size;
    g.lineStyle(2, color, 0.6 * a * (1 - phase));
    g.lineBetween(sx, 0, sx + (r() - 0.5) * 6, -rise);
  }
}

function drawParticle(g: Phaser.GameObjects.Graphics, p: ParticleView, age: number): void {
  if (age < 0) return;
  if (p.kind === 'dust') {
    const t = age / p.ttl;
    const r = p.size * (1 + Math.min(1, t) * 0.6);
    g.fillStyle(DUST, 0.5 * fade(age, p.ttl));
    g.fillCircle(p.x, -p.y, r);
    return;
  }
  const seed = Math.floor(Math.abs(p.x * 97 + p.z * 13)) % DEBRIS.length;
  g.fillStyle(DEBRIS[seed]!, fade(age, p.ttl));
  g.fillRect(p.x - p.size / 2, -p.y - p.size / 2, p.size, p.size);
}
