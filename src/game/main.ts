import '@fontsource/press-start-2p';
import Phaser from 'phaser';
import { loadAtlas, type LoadedAtlas } from '../anim/atlas.ts';
import { audio } from '../audio/sfx.ts';
import { roster } from '../characters/index.ts';
import { lockedSlots } from '../characters/plan.ts';
import { validateCharacter } from '../characters/validate.ts';
import { Keyboard } from '../input/keyboard.ts';
import type { CharacterDef } from '../sim/types.ts';
import { FightScene } from './fight.ts';
import { type FighterEntry, CharacterSelect } from './select.ts';
import { SpriteSheet } from './sprite-sheet.ts';
import './style.css';

/**
 * Entry point. Each sheet loads on its own, so one missing fighter does not stop the others. A fighter is only
 * selectable when its art is present and its definition validates. The match is a Phaser game created on
 * demand and destroyed when it ends or the player presses Esc.
 */
const STAGE_SHEETS = ['fx', 'stage'];
const app = document.getElementById('app')!;
const hud = document.getElementById('hud')!;
const flash = document.getElementById('flash');
const root = document.getElementById('game')!;

let atlases: Map<string, LoadedAtlas> = new Map();
let entries: FighterEntry[] = [];
let game: Phaser.Game | null = null;
let select: CharacterSelect | null = null;

function message(text: string): void {
  document.body.classList.add('menu');
  hud.innerHTML = '';
  app.hidden = false;
  app.innerHTML = `<div class="title"><h1>ANIME CLASH</h1><p class="sub">Prototype · teams of 1 to 6 · original fighters</p><p class="hint">${text}</p></div>`;
}

/** Validates one fighter against its art. Returns why it cannot be chosen, or null when it can. */
function availability(def: CharacterDef, atlas: LoadedAtlas | undefined): string | null {
  if (!atlas) return 'ART NOT LOADED';
  const clips = new Set(Object.keys(atlas.meta.clips));
  if (!clips.has('idle')) return 'ART HAS NO IDLE';
  const issues = validateCharacter(def, clips);
  if (issues.length) {
    console.warn(issues.join('\n'));
    return 'DEFINITION INVALID';
  }
  return null;
}

async function boot(): Promise<void> {
  message('Loading art…');
  const ids = [...new Set([...roster.map((c) => c.id), ...STAGE_SHEETS])];
  const results = await Promise.allSettled(ids.map((id) => loadAtlas(id).then((a) => [id, a] as const)));
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') atlases.set(r.value[0], r.value[1]);
    else console.warn(`Sheet ${ids[i]} did not load: ${(r.reason as Error).message}`);
  });
  for (const id of STAGE_SHEETS) {
    if (!atlases.has(id)) {
      message(`Stage art "${id}" did not load. Run npm run assets.`);
      return;
    }
  }
  entries = roster.map((def) => {
    const atlas = atlases.get(def.id);
    return { def, sheet: atlas ? new SpriteSheet(atlas) : null, unavailable: availability(def, atlas) };
  });
  showSelect();
}

function showSelect(): void {
  hud.innerHTML = '';
  app.hidden = false;
  app.innerHTML = '';
  document.body.classList.add('menu');
  select?.destroy();
  // Planned fighters that are not playable yet are shown locked. They can never be chosen.
  // Every fighter in the roster is already an entry (locked or not), so only planned ids outside it are shown here.
  const locked = lockedSlots(new Set(entries.map((e) => e.def.id)));
  select = new CharacterSelect({ root: app, entries, locked, onFight: begin });
  select.start();
}

function begin(teams: { p1: string[]; cpu: string[] }): void {
  // Browsers only allow audio after a user gesture; the confirm click is one.
  audio.start();
  document.body.classList.remove('menu');
  select?.destroy();
  select = null;
  app.hidden = true;
  game?.destroy(true);
  const scene = new FightScene({
    atlases,
    teams: [teams.p1, teams.cpu],
    seed: Math.floor(Math.random() * 1e9),
    fixture: new URLSearchParams(location.search).get('fixture') === 'full-meter' ? 'full-meter' : undefined,
    hud,
    flash,
    onExit: () => setTimeout(exit, 0),
  });
  game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: root,
    width: 1620,
    height: 900,
    backgroundColor: '#0b0a18',
    pixelArt: true,
    roundPixels: true,
    render: { antialias: false, powerPreference: 'high-performance' },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    fps: { target: 60 },
    banner: false,
    scene,
  });
}

function exit(): void {
  game?.destroy(true);
  game = null;
  showSelect();
}

const help = document.getElementById('help');
const helpHint = document.getElementById('help-hint');
/** The keys panel is hidden during fights so it never covers the battlefield. H (or the hint) opens it. */
function toggleHelp(): void {
  const open = document.body.classList.toggle('show-help');
  helpHint?.setAttribute('aria-expanded', String(open));
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyH' && !e.repeat) toggleHelp();
});
helpHint?.addEventListener('click', toggleHelp);
if (help) help.innerHTML = Keyboard.help.map(([k, v]) => `<div><kbd>${k}</kbd> ${v}</div>`).join('');
void boot();
