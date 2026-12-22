import type Phaser from 'phaser';

/** Plain data the drawing needs. The fx layer produces these; render does not import fx. */
export interface MarkView {
  readonly kind: 'crack' | 'crater' | 'shock';
  readonly x: number;
  readonly z: number;
  readonly size: number;
  readonly seed: number;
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
 * Draws the aftermath with Phaser graphics: cracks, craters, shockwave rings, dust puffs and debris. Every
 * shape is drawn in code, so there are no sprites to load. Each effect fades over its own lifetime.
 * Stage y is up; Phaser y is down, so a floor point is (x, 0) and a height y is drawn at -y.
 */

const CRACK = 0x2a1a2e;
const CRACK_LIGHT = 0xffd9a8;
const CRATER_FILL = 0x221a2c;
const CRATER_RIM = 0xffe6b8;
const SHOCK = 0xfff1c9;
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
  if (m.kind === 'crack') drawCrack(g, m, age);
  else if (m.kind === 'crater') drawCrater(g, m, age);
  else drawShock(g, m, age);
}

function drawCrack(g: Phaser.GameObjects.Graphics, m: MarkView, age: number): void {
  const a = fade(age, m.ttl) * 0.85;
  const r = rand(m.seed);
  const branches = 4 + Math.floor(r() * 3);
  for (let b = 0; b < branches; b++) {
    const dir = (b / branches) * Math.PI - Math.PI * 0.05 + (r() - 0.5) * 0.4;
    let px = m.x, py = 0;
    const steps = 3 + Math.floor(r() * 3);
    g.lineStyle(2, CRACK, a);
    for (let s = 0; s < steps; s++) {
      const len = (7 + r() * 9) * m.size;
      const nx = px + Math.cos(dir) * len * (1 + (r() - 0.5) * 0.4);
      const ny = py + Math.sin(dir) * len * 0.35 + (r() - 0.3) * 4;
      g.lineBetween(px, py, nx, ny);
      px = nx;
      py = ny;
    }
    // A thin highlight on the broken edge, so cracks read on the light stage.
    g.lineStyle(1, CRACK_LIGHT, a * 0.5);
    g.lineBetween(m.x, 0, px, py - 1);
  }
}

function drawCrater(g: Phaser.GameObjects.Graphics, m: MarkView, age: number): void {
  const a = fade(age, m.ttl);
  const w = 90 * m.size;
  const h = 16 * m.size;
  g.fillStyle(CRATER_FILL, 0.55 * a);
  g.fillEllipse(m.x, 1, w, h);
  g.lineStyle(2, CRATER_RIM, 0.7 * a);
  g.strokeEllipse(m.x, 0, w + 6, h + 2);
}

function drawShock(g: Phaser.GameObjects.Graphics, m: MarkView, age: number): void {
  const t = Math.min(1, age / m.ttl);
  const rx = 24 + 180 * t * m.size;
  const ry = rx * 0.22;
  g.lineStyle(3, SHOCK, 0.9 * (1 - t));
  g.strokeEllipse(m.x, 0, rx * 2, ry * 2);
}

function drawParticle(g: Phaser.GameObjects.Graphics, p: ParticleView, age: number): void {
  if (p.kind === 'dust') {
    const t = age / p.ttl;
    const r = p.size * (1 + Math.min(1, t) * 0.6);
    g.fillStyle(DUST, 0.45 * fade(age, p.ttl));
    g.fillCircle(p.x, -p.y, r);
    return;
  }
  const seed = Math.floor(Math.abs(p.x * 97 + p.z * 13)) % DEBRIS.length;
  g.fillStyle(DEBRIS[seed]!, fade(age, p.ttl));
  g.fillRect(p.x - p.size / 2, -p.y - p.size / 2, p.size, p.size);
}
