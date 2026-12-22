import { describe, expect, it } from 'vitest';
import { tenka } from '../src/characters/tenka/index.ts';
import { sumi } from '../src/characters/sumi/index.ts';
import { validateCharacter } from '../src/characters/validate.ts';
import type { CharacterDef } from '../src/sim/types.ts';

describe('cinematic sequence definitions', () => {
  it('keeps the authored Tenka and Sumi timelines valid, ordered and within their lengths', () => {
    expect(validateCharacter(tenka)).toEqual([]);
    expect(validateCharacter(sumi)).toEqual([]);
  });

  it('rejects a sequence with out-of-order and out-of-range timestamps', () => {
    const broken: CharacterDef = {
      ...tenka,
      sequences: {
        ...tenka.sequences,
        broken: {
          id: 'broken',
          len: 4,
          steps: [
            { at: 3, do: 'sfx', id: 'first' },
            { at: 2, do: 'sfx', id: 'second' },
            { at: 5, do: 'sfx', id: 'past-end' },
          ],
        },
      },
    };
    const issues = validateCharacter(broken);
    expect(issues).toContain('tenka: sequence broken steps are not in chronological order at step 1');
    expect(issues).toContain('tenka: sequence broken step 2 has tick 5 outside 0..4');
  });

  it('rejects missing or non-positive sequence durations and mismatched ids', () => {
    const broken: CharacterDef = {
      ...tenka,
      sequences: {
        ...tenka.sequences,
        broken: { id: 'other', len: 0, steps: [] },
      },
    };
    const issues = validateCharacter(broken);
    expect(issues).toContain('tenka: sequence key broken does not match its id other');
    expect(issues).toContain('tenka: sequence other has no positive length');
  });
});
