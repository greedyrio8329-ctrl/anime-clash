import { parseInput } from '../sim/cpu.ts';
import { type CharacterDef, type MoveDef } from '../sim/types.ts';

/** Logical sound and hook ids the simulation can emit. Anything else is a typo in a character definition. */
const HOOKS = new Set(['fuse', 'detonate', 'pool.tip', 'inkstep', 'thorns']);
const KINDS = new Set(['light', 'heavy', 'special', 'throw', 'super', 'ultimate']);
const BUTTONS = new Set(['LIGHT', 'HEAVY', 'SPECIAL', 'THROW', 'SUPER']);

/**
 * Checks one character definition for references and values that would break a fight. Returns the problems
 * found; an empty list means the definition is usable. `clips` is the set of clip names in the fighter's
 * baked atlas, or null when the art is not loaded yet (the art checks are then skipped).
 */
export function validateCharacter(def: CharacterDef, clips: ReadonlySet<string> | null = null): string[] {
  const out: string[] = [];
  const bad = (msg: string): void => {
    out.push(`${def.id}: ${msg}`);
  };
  if (!def.id) bad('missing id');
  if (!def.name || !def.fullName) bad('missing name');
  if (!def.source?.title) bad('missing source label');
  if (!def.role) bad('missing role');
  if (def.guide.length === 0) bad('no move guide');

  for (const [k, v] of Object.entries(def.stats)) {
    if (!Number.isFinite(v)) bad(`stat ${k} is not a number`);
  }
  if (def.stats.hp <= 0) bad('hp must be positive');
  if (def.stats.weight <= 0) bad('weight must be positive');
  for (const [k, v] of Object.entries(def.sfx)) {
    if (!v) bad(`sfx slot ${k} is empty`);
  }
  if (!(def.reaction.stun > 0) || !(def.reaction.push > 0)) bad('reaction multipliers must be positive');

  const moveIds = new Set(Object.keys(def.moves));
  const cancelOk = (into: string): boolean => into.startsWith('#') || moveIds.has(into);
  for (const [key, m] of Object.entries(def.moves)) {
    checkMove(def, key, m, bad, clips, cancelOk);
  }

  for (const cmd of def.commands) {
    if (!moveIds.has(cmd.move)) bad(`command ${cmd.btn} ${cmd.dir} names missing move ${cmd.move}`);
    if (!BUTTONS.has(cmd.btn)) bad(`command names unknown button ${cmd.btn}`);
  }

  for (const [key, seq] of Object.entries(def.sequences)) {
    if (seq.id !== key) bad(`sequence key ${key} does not match its id ${seq.id}`);
    if (!Number.isFinite(seq.len) || seq.len <= 0) bad(`sequence ${seq.id} has no positive length`);
    let lastAt = -1;
    for (let i = 0; i < seq.steps.length; i++) {
      const op = seq.steps[i]!;
      if (!Number.isInteger(op.at) || op.at < 0 || op.at > seq.len) {
        bad(`sequence ${seq.id} step ${i} has tick ${op.at} outside 0..${seq.len}`);
      }
      if (op.at < lastAt) bad(`sequence ${seq.id} steps are not in chronological order at step ${i}`);
      lastAt = op.at;
      if (op.do === 'anim' && clips && !clips.has(op.clip)) bad(`sequence ${seq.id} uses missing clip ${op.clip}`);
      if (op.do === 'hook' && !HOOKS.has(op.id)) bad(`sequence ${seq.id} uses unknown hook ${op.id}`);
      if (op.do === 'move' && op.over !== undefined && (!Number.isFinite(op.over) || op.over <= 0)) {
        bad(`sequence ${seq.id} step ${i} has a non-positive move duration`);
      }
      if (op.do === 'hit' && (!Number.isFinite(op.dmg) || op.dmg < 0 || !op.fx)) {
        bad(`sequence ${seq.id} step ${i} has invalid hit presentation data`);
      }
    }
  }

  for (const [key, p] of Object.entries(def.projectiles)) {
    if (!p.sprite) bad(`projectile ${key} has no sprite`);
    if (p.life <= 0) bad(`projectile ${key} has no life`);
  }

  const ai = def.ai;
  for (const o of [...ai.pokes, ...ai.specials]) {
    try {
      parseInput(o.input);
    } catch {
      bad(`AI input "${o.input}" is not a valid button`);
    }
    if (o.min > o.max) bad(`AI input "${o.input}" has min above max`);
  }
  for (const c of ai.combos) {
    for (const s of c.steps) {
      try {
        parseInput(s);
      } catch {
        bad(`AI combo step "${s}" is not a valid button`);
      }
    }
  }
  if (!ai.marks && [...ai.pokes, ...ai.specials].some((o) => o.when === 'marks')) {
    bad('AI uses a "marks" option but defines no marks predicate');
  }
  return out;
}

function checkMove(
  def: CharacterDef,
  key: string,
  m: MoveDef,
  bad: (msg: string) => void,
  clips: ReadonlySet<string> | null,
  cancelOk: (into: string) => boolean,
): void {
  if (m.id !== key) bad(`move key ${key} does not match its id ${m.id}`);
  if (!KINDS.has(m.kind)) bad(`move ${m.id} has unknown kind ${m.kind}`);
  if (!(m.total > 0)) bad(`move ${m.id} has no length`);
  if (clips && !clips.has(m.clip)) bad(`move ${m.id} uses missing clip ${m.clip}`);
  for (const h of m.hits ?? []) {
    if (h.from > h.to) bad(`move ${m.id} has a hit window that ends before it starts`);
    if (!h.hit.fx) bad(`move ${m.id} has a hit with no effect`);
  }
  for (const r of m.cancel ?? []) {
    for (const into of r.into) if (!cancelOk(into)) bad(`move ${m.id} cancels into missing move ${into}`);
  }
  for (const c of m.cues ?? []) {
    if (c.do === 'spawn' && !def.projectiles[c.id]) bad(`move ${m.id} spawns missing projectile ${c.id}`);
    if (c.do === 'hook' && !HOOKS.has(c.id)) bad(`move ${m.id} calls unknown hook ${c.id}`);
  }
  if (m.sequence && !def.sequences[m.sequence]) bad(`move ${m.id} starts missing sequence ${m.sequence}`);
  if (m.kind === 'ultimate' && !(m.cost && m.cost > 0)) bad(`ultimate ${m.id} must have a cost`);
}
