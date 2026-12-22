import { Btn } from '../sim/types.ts';
import type { InputSource } from './source.ts';

/** Player 1 keys. Arrow keys move and guard; Z, X, C, V, D are the attack buttons; E switches fighter. */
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
  KeyE: Btn.SWITCH,
};

export class Keyboard implements InputSource {
  private bits = 0;
  private latched = 0;
  private readonly down = (e: KeyboardEvent): void => this.set(e, true);
  private readonly up = (e: KeyboardEvent): void => this.set(e, false);
  private readonly blur = (): void => {
    this.bits = 0;
    this.latched = 0;
  };

  private readonly target: Window;

  constructor(target: Window = window) {
    this.target = target;
    target.addEventListener('keydown', this.down);
    target.addEventListener('keyup', this.up);
    target.addEventListener('blur', this.blur);
  }

  private set(e: KeyboardEvent, on: boolean): void {
    const bit = MAP[e.code];
    if (bit === undefined) return;
    e.preventDefault();
    if (on) {
      this.bits |= bit;
      // Latch the press so a tap shorter than one simulation tick is not lost.
      this.latched |= bit;
    } else this.bits &= ~bit;
  }

  /**
   * Held buttons, plus any press that started since the last read. Presses are detected by the simulation from
   * changes between ticks; a latched press is delivered once, on the next tick.
   */
  read(): number {
    const out = this.bits | this.latched;
    this.latched = 0;
    return out;
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.down);
    this.target.removeEventListener('keyup', this.up);
    this.target.removeEventListener('blur', this.blur);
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
    ['E', 'Switch fighter (team modes)'],
    ['Esc', 'Back to title'],
  ] as const;
}
