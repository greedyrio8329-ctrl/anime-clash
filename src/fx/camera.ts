/**
 * Camera effects that are not plain framing: shake limits and cinematic beats for super and ultimate moves.
 * Pure logic. The fight scene reads the numbers and applies them to Phaser's camera.
 */

/**
 * Limits camera shake so that many fighters hitting at once cannot shake the screen constantly. A shake
 * closer than `gap` ticks to the last accepted one is dropped; the power of an accepted shake is capped.
 */
export class ShakeGate {
  private last = -Infinity;
  /** Shakes dropped by the gate, for stats. */
  dropped = 0;

  constructor(
    private readonly gap = 6,
    private readonly maxPower = 5,
  ) {}

  /** Returns the power to use, or 0 when this shake is dropped. */
  allow(power: number, now: number): number {
    if (power <= 0) return 0;
    if (now - this.last < this.gap) {
      this.dropped++;
      return 0;
    }
    this.last = now;
    return Math.min(power, this.maxPower);
  }
}

/** What the camera should do this tick, relative to the normal framing. */
export interface CameraBeat {
  /** Multiplies the framed zoom. 1 means no change. */
  zoom: number;
  /** Stage x the camera should lean toward, and how far (0 to 1) to lean. */
  focusX: number;
  weight: number;
  /** Which beat is playing, for tests and stats. */
  phase: 'none' | 'activate' | 'impact';
}

export const NO_BEAT: CameraBeat = { zoom: 1, focusX: 0, weight: 0, phase: 'none' };

/** Beat lengths in ticks. Super moves are short; ultimates are longer but still bounded. */
export const SUPER_BEAT_TICKS = 42;
export const ULTIMATE_BEAT_TICKS = 62;
const IMPACT_TICKS = 18;

interface Beat {
  phase: 'activate' | 'impact';
  born: number;
  len: number;
  x: number;
  zoom: number;
}

/**
 * One cinematic camera state. An activation (super or ultimate flash) pushes in toward the attacker; a
 * massive hit gives a short punch. The latest beat wins. Every beat ends by itself, returning to NO_BEAT.
 */
export class CinematicCamera {
  private beat: Beat | null = null;

  /** Starts the activation beat of a super or ultimate. Length follows the move kind, never the flash length. */
  activate(kind: 'super' | 'ultimate', x: number, now: number): void {
    const len = kind === 'ultimate' ? ULTIMATE_BEAT_TICKS : SUPER_BEAT_TICKS;
    this.beat = { phase: 'activate', born: now, len, x, zoom: kind === 'ultimate' ? 1.22 : 1.12 };
  }

  /** A short punch in on a massive hit. Does not replace a running activation. */
  impact(x: number, now: number): void {
    if (this.beat?.phase === 'activate' && now - this.beat.born < this.beat.len) return;
    this.beat = { phase: 'impact', born: now, len: IMPACT_TICKS, x, zoom: 1.1 };
  }

  /** The beat at tick `now`. The zoom eases back to 1 over the beat. */
  view(now: number): CameraBeat {
    const b = this.beat;
    if (!b) return NO_BEAT;
    const age = now - b.born;
    if (age < 0) return NO_BEAT;
    if (age >= b.len) {
      this.beat = null;
      return NO_BEAT;
    }
    // Hold briefly at full push, then ease back so the camera does not snap.
    const hold = Math.min(1, age / Math.max(1, b.len * 0.3));
    const ease = 1 - Math.pow(age / b.len, 2);
    const k = Math.min(hold, ease);
    return { zoom: 1 + (b.zoom - 1) * k, focusX: b.x, weight: 0.35 * k, phase: b.phase };
  }

  get active(): boolean {
    return this.beat !== null;
  }
}
