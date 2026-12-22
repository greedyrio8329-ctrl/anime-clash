/**
 * An input device. The simulation only sees button bits, so keyboard, gamepad and touch sources are
 * interchangeable. Gamepad support is planned; add a class that implements this interface and select it in
 * src/game/fight.ts.
 */
export interface InputSource {
  /** Currently held buttons as Btn bits. */
  read(): number;
  dispose(): void;
}
