import { describe, expect, it } from 'vitest';
import { Keyboard } from '../src/input/keyboard.ts';
import { Btn } from '../src/sim/types.ts';

/** A minimal window stand-in: records listeners so the test can fire key events. */
function fakeWindow(): { target: Window; fire: (type: string, code: string) => void } {
  const listeners = new Map<string, ((e: unknown) => void)[]>();
  const target = {
    addEventListener: (t: string, fn: (e: unknown) => void) => listeners.set(t, [...(listeners.get(t) ?? []), fn]),
    removeEventListener: () => undefined,
  } as unknown as Window;
  return {
    target,
    fire: (type, code) => {
      for (const fn of listeners.get(type) ?? []) fn({ code, preventDefault: () => undefined });
    },
  };
}

describe('keyboard input', () => {
  it('a tap shorter than one tick is still delivered once', () => {
    const w = fakeWindow();
    const kb = new Keyboard(w.target);
    w.fire('keydown', 'KeyZ');
    w.fire('keyup', 'KeyZ');
    expect(kb.read() & Btn.LIGHT).toBe(Btn.LIGHT);
    expect(kb.read() & Btn.LIGHT).toBe(0);
    kb.dispose();
  });

  it('a held key stays held across ticks', () => {
    const w = fakeWindow();
    const kb = new Keyboard(w.target);
    w.fire('keydown', 'ArrowRight');
    expect(kb.read() & Btn.RIGHT).toBe(Btn.RIGHT);
    expect(kb.read() & Btn.RIGHT).toBe(Btn.RIGHT);
    w.fire('keyup', 'ArrowRight');
    expect(kb.read() & Btn.RIGHT).toBe(0);
    kb.dispose();
  });

  it('unmapped keys are ignored', () => {
    const w = fakeWindow();
    const kb = new Keyboard(w.target);
    w.fire('keydown', 'KeyQ');
    expect(kb.read()).toBe(0);
    kb.dispose();
  });
});
