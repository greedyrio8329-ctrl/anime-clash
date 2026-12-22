import type { Clip } from './lib/clip.ts';
import type { CharacterModel } from './lib/model.ts';
import { sumiClips } from './characters/sumi.clips.ts';
import { sumi } from './characters/sumi.model.ts';
import { tenkaClips } from './characters/tenka.clips.ts';
import { tenka } from './characters/tenka.model.ts';

/** Fighters the baker renders. Adding one here is the only wiring a new procedural character needs. */
export const roster: readonly { model: CharacterModel; clips: readonly Clip[] }[] = [
  { model: tenka, clips: tenkaClips },
  { model: sumi, clips: sumiClips },
];
