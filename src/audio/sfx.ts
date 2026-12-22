/**
 * Sound effects synthesised in Web Audio from noise and oscillators. No recorded or third-party sound is used.
 * Any id can be replaced later with a file; until then, unknown ids fall back to a whoosh.
 */
type Recipe = (ctx: AudioContext, out: AudioNode, t: number) => void;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<string, number>();

  /** Must run from a user gesture. */
  start(): void {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 1;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] = seed / 2147483648 - 1;
    }
  }

  get ready(): boolean {
    return this.ctx !== null;
  }

  play(id: string, now = performance.now()): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const prev = this.last.get(id) ?? -1e9;
    if (now - prev < 25) return;
    this.last.set(id, now);
    const r = recipe(id);
    r(this.ctx, this.master, this.ctx.currentTime);
  }

  noise(ctx: AudioContext, out: AudioNode, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, vol: number, q = 1): void {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(out);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  tone(ctx: AudioContext, out: AudioNode, t: number, dur: number, f0: number, f1: number, vol: number, type: OscillatorType = 'sine'): void {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
}

const whoosh: Recipe = (ctx, out, t) => {
  const s = sfx;
  s.noise(ctx, out, t, 0.14, 'bandpass', 600, 2600, 0.5, 1.4);
};
const brushWet: Recipe = (ctx, out, t) => {
  sfx.noise(ctx, out, t, 0.2, 'lowpass', 1400, 300, 0.45, 0.8);
  sfx.noise(ctx, out, t + 0.02, 0.12, 'bandpass', 900, 1800, 0.18, 2);
};
const thud: Recipe = (ctx, out, t) => {
  sfx.tone(ctx, out, t, 0.22, 150, 42, 0.9, 'sine');
  sfx.noise(ctx, out, t, 0.12, 'lowpass', 900, 120, 0.6, 0.7);
};
const crack: Recipe = (ctx, out, t) => {
  sfx.noise(ctx, out, t, 0.06, 'highpass', 3000, 6000, 0.6, 1);
  sfx.tone(ctx, out, t, 0.08, 900, 300, 0.25, 'square');
};
const hitLight: Recipe = (ctx, out, t) => {
  crack(ctx, out, t);
  sfx.noise(ctx, out, t, 0.08, 'bandpass', 1800, 700, 0.35, 1.2);
};
const hitHeavy: Recipe = (ctx, out, t) => {
  thud(ctx, out, t);
  crack(ctx, out, t + 0.01);
  sfx.noise(ctx, out, t, 0.3, 'lowpass', 700, 90, 0.5, 0.6);
};
const firework: Recipe = (ctx, out, t) => {
  sfx.noise(ctx, out, t, 0.9, 'highpass', 2500, 9000, 0.22, 0.7);
  sfx.tone(ctx, out, t, 0.6, 220, 1400, 0.12, 'triangle');
  crack(ctx, out, t + 0.45);
};
const rise: Recipe = (ctx, out, t) => {
  sfx.tone(ctx, out, t, 0.9, 180, 1100, 0.14, 'sawtooth');
};
const wet: Recipe = (ctx, out, t) => {
  sfx.noise(ctx, out, t, 0.35, 'lowpass', 500, 120, 0.7, 0.5);
};
const tick: Recipe = (ctx, out, t) => {
  sfx.tone(ctx, out, t, 0.05, 1800, 1200, 0.12, 'square');
};
const stamp: Recipe = (ctx, out, t) => {
  thud(ctx, out, t);
};
/** Metal bite of a boathook: a short bright ring with a click. */
const hookTing: Recipe = (ctx, out, t) => {
  sfx.tone(ctx, out, t, 0.35, 2100, 1500, 0.14, 'triangle');
  sfx.noise(ctx, out, t, 0.04, 'highpass', 4000, 7000, 0.3, 1);
};
/** Rope under load: a rising creak and a whip-crack at the end of the line. */
const ropeWhip: Recipe = (ctx, out, t) => {
  sfx.tone(ctx, out, t, 0.25, 240, 520, 0.12, 'sawtooth');
  sfx.noise(ctx, out, t + 0.18, 0.07, 'highpass', 2500, 6000, 0.35, 1);
};
/** Water pulled and sloshing: a wet sweep that falls in pitch. */
const tideWash: Recipe = (ctx, out, t) => {
  sfx.noise(ctx, out, t, 0.45, 'bandpass', 1400, 280, 0.4, 0.9);
  sfx.tone(ctx, out, t, 0.4, 320, 120, 0.08, 'sine');
};
/** Stone: a low, gritty thud. */
const stoneThud: Recipe = (ctx, out, t) => {
  sfx.tone(ctx, out, t, 0.3, 110, 36, 1, 'sine');
  sfx.noise(ctx, out, t, 0.2, 'lowpass', 600, 90, 0.7, 0.8);
};

let sfx: Sfx = new Sfx();

function recipe(id: string): Recipe {
  if (id.startsWith('hit.')) return id === 'hit.light' ? hitLight : hitHeavy;
  if (id.startsWith('swing') || id === 'rocket') return id === 'rocket' ? firework : whoosh;
  if (id.startsWith('brush')) return brushWet;
  if (id.startsWith('firework') || id.startsWith('mortar') || id === 'barrage' || id === 'launch' || id === 'finale') return firework;
  if (id.startsWith('ink')) return wet;
  if (id.startsWith('charge') || id === 'whistle' || id === 'serpent') return rise;
  if (id === 'fuse') return tick;
  if (id.startsWith('stamp')) return stamp;
  if (id === 'grab') return thud;
  if (id.startsWith('hook')) return hookTing;
  if (id.startsWith('rope')) return ropeWhip;
  if (id.startsWith('tide')) return tideWash;
  if (id.startsWith('stone') || id === 'quake') return stoneThud;
  return whoosh;
}

/** Shared instance used by the game. */
export const audio = {
  start(): void {
    sfx.start();
  },
  play(id: string): void {
    sfx.play(id);
  },
  get ready(): boolean {
    return sfx.ready;
  },
};
