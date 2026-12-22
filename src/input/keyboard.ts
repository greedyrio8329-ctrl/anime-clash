import { Btn } from '../sim/types.ts';
import type { InputSource } from './source.ts';

/** Player 1 keys. Arrow keys move and guard; Z, X, C, V, D are the attack buttons. */
const MAP: Record<string, number> = {
  ArrowLeft: Btn.LEFT,
  ArrowRight: Btn.RIGHT,
  ArrowUp: Btn.JUMP,
  ArrowDown: Btn.GUARD,
  KeyW: Btn.UP,
  KeyS: Btn.DOWN,
  KeyZ: Btn.LIGHT,
  KeyX: Btn.HEAVY,
  KeyC: Btn.SPECIAL,
  KeyV: Btn.THROW,
  KeyD: Btn.SUPER,
};

export class Keyboard implements InputSource {
  private bits = 0;
  private readonly down = (e: KeyboardEvent): void => this.set(e, true);
  private readonly up = (e: KeyboardEvent): void => this.set(e, false);
  private readonly blur = (): void => {
    this.bits = 0;
  };

  constructor(target: Window = window) {
    target.addEventListener('keydown', this.down);
    target.addEventListener('keyup', this.up);
    target.addEventListener('blur', this.blur);
  }

  private set(e: KeyboardEvent, on: boolean): void {
    const bit = MAP[e.code];
    if (bit === undefined) return;
    e.preventDefault();
    if (on) this.bits |= bit;
    else this.bits &= ~bit;
  }

  /** Current held buttons. Presses are detected by the simulation from changes between ticks. */
  read(): number {
    return this.bits;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.down);
    window.removeEventListener('keyup', this.up);
    window.removeEventListener('blur', this.blur);
  }

  static readonly help = [
    ['← →', 'Move · hold back to guard'],
    ['↑', 'Jump'],
    ['W / S', 'Step toward / away in depth'],
    ['Z', 'Light'],
    ['X', 'Heavy'],
    ['C', 'Special'],
    ['V', 'Throw'],
    ['D', 'Super / Ultimate'],
    ['Esc', 'Back to title'],
  ] as const;
}
