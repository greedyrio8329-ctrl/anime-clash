import '@fontsource/press-start-2p';
import Phaser from 'phaser';
import { loadAtlas, type LoadedAtlas } from '../anim/atlas.ts';
import { audio } from '../audio/sfx.ts';
import { roster } from '../characters/index.ts';
import { Keyboard } from '../input/keyboard.ts';
import { FightScene } from './fight.ts';
import './style.css';

/**
 * Entry point. Loads the baked art once, then shows the title screen. A match is a Phaser game created on
 * demand and destroyed when it ends or the player presses Esc.
 */
const SHEETS = ['tenka', 'sumi', 'fx', 'stage'];
const app = document.getElementById('app')!;
const hud = document.getElementById('hud')!;
const flash = document.getElementById('flash');
const root = document.getElementById('game')!;

let atlases: Map<string, LoadedAtlas> | null = null;
let game: Phaser.Game | null = null;

function title(hint = 'Loading art…'): void {
  hud.innerHTML = '';
  app.hidden = false;
  app.innerHTML = `
    <div class="title">
      <h1>ANIME CLASH</h1>
      <p class="sub">Prototype · 1 v 1 · original fighters</p>
      <div class="picks">
        ${roster.map((c) => `<button data-id="${c.id}" style="--c:${c.colors.main}"><b>${c.name}</b><span>${c.fullName}</span><em>${c.style}</em></button>`).join('')}
      </div>
      <p class="hint">${hint}</p>
    </div>`;
  app.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach((b) => {
    b.disabled = atlases === null;
    b.addEventListener('click', () => begin(b.dataset.id!));
  });
}

async function boot(): Promise<void> {
  title();
  try {
    const loaded = await Promise.all(SHEETS.map((id) => loadAtlas(id).then((a) => [id, a] as const)));
    atlases = new Map(loaded);
    title('Choose your fighter. The other fighter is the CPU.');
  } catch (e) {
    title(`Assets did not load: ${(e as Error).message}`);
  }
}

function begin(player: string): void {
  if (!atlases) return;
  // Browsers only allow audio after a user gesture; this click is one.
  audio.start();
  app.hidden = true;
  app.innerHTML = '';
  const cpu = roster.find((c) => c.id !== player)!.id;
  game?.destroy(true);
  const scene = new FightScene({
    atlases,
    player,
    cpu,
    seed: Math.floor(Math.random() * 1e9),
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
  title('Choose your fighter. The other fighter is the CPU.');
}

const help = document.getElementById('help');
if (help) help.innerHTML = Keyboard.help.map(([k, v]) => `<div><kbd>${k}</kbd> ${v}</div>`).join('');
void boot();
