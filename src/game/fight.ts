import Phaser from 'phaser';
import type { LoadedAtlas } from '../anim/atlas.ts';
import { clipOf } from '../anim/clip.ts';
import { audio } from '../audio/sfx.ts';
import { character, resolveSfx } from '../characters/index.ts';
import { Effects } from '../fx/director.ts';
import { Keyboard } from '../input/keyboard.ts';
import type { InputSource } from '../input/source.ts';
import { type Draw, SpriteRenderer, VIEW_CENTER, ZOOM } from '../render/renderer.ts';
import { addAtlasTexture } from '../render/textures.ts';
import { makeBrain, think, type Brain } from '../sim/cpu.ts';
import { TPS, type CharacterDef } from '../sim/types.ts';
import { type Event, makeWorld, step, type World } from '../sim/world.ts';
import { Hud } from '../ui/hud.ts';

export interface FightDeps {
  atlases: ReadonlyMap<string, LoadedAtlas>;
  player: string;
  cpu: string;
  seed: number;
  hud: HTMLElement;
  flash: HTMLElement | null;
  onExit: () => void;
}

/**
 * One 1v1 match as a Phaser scene. A fixed 60 Hz simulation runs inside Phaser's loop; each frame draws the
 * current state. The simulation is the only thing that changes game state.
 */
export class FightScene extends Phaser.Scene {
  private world!: World;
  private brains!: [Brain | null, Brain | null];
  private defs!: [CharacterDef, CharacterDef];
  private sprites!: SpriteRenderer;
  private fx!: Effects;
  private hud!: Hud;
  private device!: InputSource;
  private acc = 0;
  private ended = false;
  readonly stats = { ticks: 0, fps: 0, sprites: 0, effects: 0 };

  constructor(private readonly deps: FightDeps) {
    super({ key: 'fight' });
  }

  create(): void {
    const { atlases } = this.deps;
    // Each fighter's sheet is named after its character id, so the fighters share one code path.
    for (const id of [this.deps.player, this.deps.cpu, 'stage']) {
      if (!this.textures.exists(id)) addAtlasTexture(this, id, atlases.get(id)!);
    }
    const fxAtlas = atlases.get('fx')!;
    addAtlasTexture(this, 'fx', fxAtlas);
    addAtlasTexture(this, 'fx', fxAtlas, 2);
    addAtlasTexture(this, 'fx', fxAtlas, 3);

    const cam = this.cameras.main;
    cam.setZoom(ZOOM);
    cam.centerOn(VIEW_CENTER.x, VIEW_CENTER.y);
    cam.setBackgroundColor('#0b0a18');

    const metas = new Map([...atlases].map(([id, a]) => [id, a.meta]));
    this.sprites = new SpriteRenderer(this, metas);
    this.fx = new Effects((clip) => clipOf(fxAtlas.meta, clip).len);

    this.defs = [character(this.deps.player), character(this.deps.cpu)];
    this.world = makeWorld(this.defs[0], this.defs[1], this.deps.seed);
    this.brains = [null, makeBrain(this.defs[1], this.deps.seed * 31 + 7)];
    this.device = new Keyboard();
    this.hud = new Hud(this.deps.hud, this.defs[0], this.defs[1]);
    this.hud.say('ROUND 1', 1500, this.time.now);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.device.dispose();
      this.hud.dispose();
      // Drop the debug handle so nothing reads a finished match.
      delete (window as unknown as { game?: unknown }).game;
    });
    this.input.keyboard?.on('keydown-ESC', () => this.deps.onExit());
    const self = this;
    (window as unknown as { game: unknown }).game = {
      get state(): World {
        return self.world;
      },
      stats: this.stats,
    };
  }

  override update(time: number, delta: number): void {
    if (!this.ended) {
      this.acc += delta / 1000;
      const dtick = 1 / TPS;
      let guard = 0;
      while (this.acc >= dtick && guard++ < 6) {
        this.acc -= dtick;
        this.tick();
      }
    }
    this.drawFrame();
    this.stats.fps = Math.round(this.game.loop.actualFps);
    this.hud.update(this.world, this.defs[0], this.defs[1], time);
  }

  /** One simulation tick, plus turning its events into effects, sound and camera. */
  private tick(): void {
    const p1 = this.device.read();
    const cpuBits = this.brains[1] ? think(this.world, this.brains[1], 1) : 0;
    const events = step(this.world, [p1, cpuBits]);
    this.stats.ticks++;
    for (const e of events) this.event(e);
  }

  private event(e: Event): void {
    const w = this.world;
    const now = this.time.now;
    switch (e.t) {
      case 'fx': this.fx.spawn(e.id, e.x, e.y, e.z, e.facing, w.tick); break;
      case 'sfx': audio.play(e.by === undefined ? e.id : resolveSfx(this.defs[e.by]!, e.id)); break;
      case 'shake':
        this.cameras.main.shake(140, Math.min(0.02, e.power * 0.0016), true);
        break;
      case 'clash': this.fx.spawn('clash', e.x, e.y, e.z, 1, w.tick); audio.play('stamp'); break;
      case 'flash': this.screenFlash(e.frames); break;
      case 'hit':
        audio.play(e.blocked ? 'hit.light' : `hit.${e.strength}`);
        if (!e.blocked && e.combo > 1) this.hud.say(`${e.combo} HITS`, 600, now);
        break;
      case 'round':
        if (e.match !== null) {
          this.hud.say(`${this.defs[e.match]!.name} WINS`, 4000, now);
          this.ended = true;
          this.time.delayedCall(4000, () => this.deps.onExit());
        } else if (e.winner !== null) this.hud.say('K.O.', 1500, now);
        else this.hud.say('TIME', 1500, now);
        break;
      case 'start':
        this.hud.say(e.round === 1 ? 'FIGHT' : `ROUND ${e.round}`, 1200, now);
        break;
    }
  }

  private screenFlash(frames: number): void {
    const el = this.deps.flash;
    if (!el) return;
    el.style.transition = 'none';
    el.style.opacity = '0.85';
    const ms = Math.max(120, (frames / TPS) * 1000);
    setTimeout(() => {
      el.style.transition = `opacity ${ms}ms ease-out`;
      el.style.opacity = '0';
    }, 0);
  }

  private drawFrame(): void {
    const w = this.world;
    const list: Draw[] = [];
    list.push({ sheet: 'stage', clip: 'sky', ct: 0, x: 0, y: 150, z: -300, facing: 1 });
    list.push({ sheet: 'stage', clip: 'hills', ct: 0, x: 0, y: 0, z: -200, facing: 1 });
    list.push({ sheet: 'stage', clip: 'near', ct: 0, x: 0, y: 0, z: -120, facing: 1 });
    for (const x of [-240, 240]) list.push({ sheet: 'stage', clip: 'floor', ct: 0, x, y: 0, z: -10, facing: 1 });
    for (const z of w.zones) list.push({ sheet: 'fx', clip: 'pool', ct: w.tick, x: z.x, y: 0, z: z.z, facing: 1 });
    for (const s of w.shots) {
      const clip = s.def.sprite === 'thorns' ? 'thorns' : s.def.sprite === 'shell' ? 'shell' : 'stroke';
      list.push({ sheet: 'fx', clip, ct: w.tick, x: s.x, y: s.y, z: s.z, facing: s.facing });
    }
    w.f.forEach((f, i) => {
      const def = this.defs[i]!;
      list.push({ sheet: def.id, clip: f.clip, ct: f.ct, x: f.x, y: f.y, z: f.z, facing: f.facing, shadow: 46 });
    });
    for (const d of this.fx.frame(w.tick)) list.push(d);
    this.stats.sprites = this.sprites.draw(list);
    this.stats.effects = this.fx.count;
  }
}
