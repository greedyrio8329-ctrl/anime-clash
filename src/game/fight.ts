import Phaser from 'phaser';
import type { LoadedAtlas } from '../anim/atlas.ts';
import { clipOf } from '../anim/clip.ts';
import { audio } from '../audio/sfx.ts';
import { character, resolveSfx } from '../characters/index.ts';
import { Effects } from '../fx/director.ts';
import { Keyboard } from '../input/keyboard.ts';
import type { InputSource } from '../input/source.ts';
import { type Draw, SpriteRenderer, VIEW_CENTER, ZOOM } from '../render/renderer.ts';
import { BAR_H, BAR_STEP, BAR_W, barLevels } from '../render/bars.ts';
import { addAtlasTexture } from '../render/textures.ts';
import { advance, leaderOf, makeControl, playerOf, type Control } from '../sim/control.ts';
import { Aftermath } from '../fx/aftermath.ts';
import { CinematicCamera, ShakeGate } from '../fx/camera.ts';
import { drawAftermath } from '../render/aftermath-view.ts';
import { TPS, type CharacterDef } from '../sim/types.ts';
import { livingOf, makeBattle, targetOf, type Event, type World } from '../sim/world.ts';
import { Hud } from '../ui/hud.ts';

/** Fighter ids for each side, in fight order. A one-vs-one match is `[[a], [b]]`. */
export type Teams = readonly [readonly string[], readonly string[]];

export interface FightDeps {
  atlases: ReadonlyMap<string, LoadedAtlas>;
  teams: Teams;
  seed: number;
  /**
   * Test-only fixture. 'full-meter' starts the lead fighter of side 0 with a full gauge, so a browser test can
   * reach an ultimate. It changes no move, cost or character value. Set from the URL in main.ts.
   */
  fixture?: 'full-meter';
  hud: HTMLElement;
  flash: HTMLElement | null;
  onExit: () => void;
}

/** Team colours: side 0 is cyan, side 1 red. Team is shown by ground ring and health bar colour. */
export const TEAM_COLOR = [0x5ad8ff, 0xff6f6f] as const;
const PLAYER_MARK = 0xffe36b;
const FOCUS_MARK = 0xff3b3b;
/** Game canvas width in pixels (see main.ts). Used to fit the camera around the fighters. */
const GAME_WIDTH = 1620;
/** Stage width kept around the outermost fighters when framing a team battle. */
const FRAME_MARGIN = 220;
const MIN_ZOOM = 2.2;


/**
 * One match as a Phaser scene, for any team sizes. A fixed 60 Hz simulation runs inside Phaser's loop; each
 * frame draws the current state. The simulation and the team controller are the only things that change game
 * state; this scene reads them and turns their events into effects, sound, camera and marks.
 */
export class FightScene extends Phaser.Scene {
  private world!: World;
  private ctl!: Control;
  /** The lead fighter of each side, whose voice and sounds the side uses. */
  private leads!: [CharacterDef, CharacterDef];
  private sprites!: SpriteRenderer;
  private fx!: Effects;
  private hud!: Hud;
  private device!: InputSource;
  private marks!: Phaser.GameObjects.Graphics;
  private acc = 0;
  private ended = false;
  /** Team battles frame the camera around the fighters. One-vs-one keeps the fixed view. */
  private framed = false;
  private camX = VIEW_CENTER.x;
  private camZoom = ZOOM;
  /** Live numbers for the performance check. `tickMs` is a moving average of simulation time per tick. */
  readonly stats = {
    ticks: 0, fps: 0, sprites: 0, effects: 0, fighters: 0, tickMs: 0, tickMsMax: 0, updateMs: 0, updateMsMax: 0,
    marks: 0, particles: 0, shakesDropped: 0, evicted: 0, cinematics: 0,
    /** Aftermath detail: energy marks, super and ultimate payouts, landed ultimate hits, and the test fixture in use. */
    energy: 0, epics: 0, ultimates: 0, ultFlashes: 0, fixture: '' as string,
  };
  private aftermath!: Aftermath;
  private aftGfx!: Phaser.GameObjects.Graphics;
  private shakes = new ShakeGate();
  private cine = new CinematicCamera();

  constructor(private readonly deps: FightDeps) {
    super({ key: 'fight' });
  }

  create(): void {
    const { atlases, teams } = this.deps;
    // Each fighter's sheet is named after its character id, so every fighter shares one drawing path.
    const ids = new Set([...teams[0], ...teams[1], 'stage']);
    for (const id of ids) {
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
    this.marks = this.add.graphics().setDepth(5000);
    // Ground aftermath sits just above the floor and below the fighters' sprites.
    this.aftGfx = this.add.graphics().setDepth(-9);
    this.aftermath = new Aftermath(this.deps.seed);

    const defs = teams.map((side) => side.map((id) => character(id))) as [CharacterDef[], CharacterDef[]];
    this.leads = [defs[0][0]!, defs[1][0]!];
    this.world = makeBattle(defs, this.deps.seed);
    if (this.deps.fixture === 'full-meter') {
      const lead = this.world.f[0]!;
      lead.meter = lead.def.mechanic.max;
      this.stats.fixture = 'full-meter';
    }
    this.ctl = makeControl(this.world, this.deps.seed);
    this.framed = defs[0].length > 1 || defs[1].length > 1;
    this.device = new Keyboard();
    this.hud = new Hud(this.deps.hud, defs);
    this.hud.say('ROUND 1', 1500, this.time.now);
    this.stats.fighters = this.world.f.length;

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
      get control(): Control {
        return self.ctl;
      },
      stats: this.stats,
      /** CSS-pixel box of a fighter's body on screen, for layout checks. Null when the index is unknown. */
      screenBox: (i: number) => self.screenBox(i),
    };
  }

  override update(time: number, delta: number): void {
    const t0 = performance.now();
    if (!this.ended) {
      this.acc += delta / 1000;
      const dtick = 1 / TPS;
      let guard = 0;
      while (this.acc >= dtick && guard++ < 6) {
        this.acc -= dtick;
        this.tick();
      }
    }
    this.frameCamera();
    this.drawFrame();
    this.drawMarks();
    this.stats.fps = Math.round(this.game.loop.actualFps);
    this.hud.update(this.world, time);
    // CPU time spent in this frame's update (simulation ticks, drawing and HUD), not counting the GPU.
    const ms = performance.now() - t0;
    this.stats.updateMs += (ms - this.stats.updateMs) * 0.05;
    this.stats.updateMsMax = Math.max(this.stats.updateMsMax * 0.995, ms);
  }

  /** One simulation tick, plus turning its events into effects, sound and camera. */
  private tick(): void {
    const human = this.device.read();
    const t0 = performance.now();
    const events = advance(this.world, this.ctl, human);
    const ms = performance.now() - t0;
    this.stats.ticks++;
    this.stats.tickMs += (ms - this.stats.tickMs) * 0.05;
    this.stats.tickMsMax = Math.max(this.stats.tickMsMax * 0.995, ms);
    for (const e of events) this.event(e);
    this.aftermath.step(this.world.tick);
  }

  private event(e: Event): void {
    const w = this.world;
    const now = this.time.now;
    switch (e.t) {
      case 'fx': this.fx.spawn(e.id, e.x, e.y, e.z, e.facing, w.tick); break;
      case 'sfx': audio.play(e.by === undefined ? e.id : resolveSfx(this.leads[e.by], e.id)); break;
      case 'shake': {
        // Many fighters can hit at once; the gate drops shakes that come too close together.
        const power = this.shakes.allow(e.power, w.tick);
        if (power > 0) this.cameras.main.shake(140, Math.min(0.02, power * 0.0016), true);
        break;
      }
      case 'clash': this.fx.spawn('clash', e.x, e.y, e.z, 1, w.tick); audio.play('stamp'); break;
      case 'flash':
        this.screenFlash(e.frames);
        if (e.kind === 'super' || e.kind === 'ultimate') {
          this.cine.activate(e.kind, leaderOf(w, e.by)?.x ?? 0, w.tick);
          this.stats.cinematics++;
          if (e.kind === 'ultimate') this.stats.ultFlashes++;
        }
        break;
      case 'hit':
        this.aftermath.onEvent(e, w.tick);
        if (!e.blocked && e.strength === 'massive') this.cine.impact(e.x, w.tick);
        audio.play(e.blocked ? 'hit.light' : `hit.${e.strength}`);
        if (!e.blocked && e.combo > 1) this.hud.say(`${e.combo} HITS`, 600, now);
        break;
      case 'ko':
        this.aftermath.onEvent(e, w.tick);
        audio.play('stamp');
        break;
      case 'round':
        if (e.match !== null) {
          this.hud.say(`${this.sideName(e.match)} WINS`, 4000, now);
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

  /** Name of a side for banners: the lead's name in one-vs-one, otherwise the team. */
  private sideName(side: 0 | 1): string {
    if (!this.framed) return this.leads[side].name;
    return side === 0 ? 'YOUR TEAM' : 'CPU TEAM';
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

  /**
   * Keeps the living fighters in view. One-vs-one keeps the original fixed view. Team battles centre on the
   * fighters and zoom out only as far as needed. Changes are eased so the camera does not jerk.
   */
  private frameCamera(): void {
    const cam = this.cameras.main;
    let tx = VIEW_CENTER.x;
    let tz = ZOOM;
    if (this.framed) {
      const xs = this.world.f.filter((f) => f.state !== 'ko').map((f) => f.x);
      if (xs.length) {
        const lo = Math.min(...xs), hi = Math.max(...xs);
        tx = (lo + hi) / 2;
        tz = Math.max(MIN_ZOOM, Math.min(ZOOM, GAME_WIDTH / (hi - lo + FRAME_MARGIN)));
      }
    }
    // Cinematic beats push the framing in toward the action, then ease back to the normal framing.
    const beat = this.cine.view(this.world.tick);
    tz *= beat.zoom;
    tx = tx * (1 - beat.weight) + beat.focusX * beat.weight;
    this.camX += (tx - this.camX) * 0.1;
    this.camZoom += (tz - this.camZoom) * 0.1;
    cam.setZoom(this.camZoom);
    cam.centerOn(this.camX, VIEW_CENTER.y);
  }

  /**
   * Ground rings in team colour, a health bar over each living fighter, a marker on the player's fighter,
   * and a red ring on the foe that fighter is facing. Bars that would overlap sideways are stacked higher, so
   * every fighter's health stays readable in a crowd. Drawn with Phaser graphics, so no per-fighter sprites.
   */
  private drawMarks(): void {
    const g = this.marks;
    g.clear();
    const w = this.world;
    const primary = playerOf(w, 0);
    const focus = primary ? targetOf(w, primary) : null;
    const level = barLevels(w.f.filter((f) => f.state !== 'ko'));
    for (const f of w.f) {
      const col = TEAM_COLOR[f.side];
      const down = f.state === 'ko';
      g.lineStyle(2, col, down ? 0.25 : 0.85);
      g.strokeEllipse(f.x, -f.y, 36, 10);
      if (down) continue;
      const top = -(f.y + f.def.stats.height + 18) - (level.get(f.index) ?? 0) * BAR_STEP;
      const frac = Math.max(0, Math.min(1, f.hp / f.def.stats.hp));
      g.fillStyle(0x000000, 0.75);
      g.fillRect(f.x - BAR_W / 2 - 1, top - 1, BAR_W + 2, BAR_H + 2);
      g.fillStyle(col, 1);
      g.fillRect(f.x - BAR_W / 2, top, BAR_W * frac, BAR_H);
      if (f === primary) {
        g.fillStyle(PLAYER_MARK, 1);
        g.fillTriangle(f.x - 4, top - 8, f.x + 4, top - 8, f.x, top - 3);
      }
      if (focus && f === focus) {
        g.lineStyle(2, FOCUS_MARK, 1);
        g.strokeEllipse(f.x, -f.y, 52, 16);
      }
    }
  }

  /** The fighter's body as a box in CSS pixels of the page: its feet, its head, and its width. */
  private screenBox(i: number): { left: number; right: number; top: number; bottom: number } | null {
    const f = this.world.f[i];
    const canvas = this.game.canvas;
    if (!f || !canvas) return null;
    const v = this.cameras.main.worldView;
    const r = canvas.getBoundingClientRect();
    const px = (wx: number): number => r.left + ((wx - v.x) / v.width) * r.width;
    const py = (wy: number): number => r.top + ((wy - v.y) / v.height) * r.height;
    const half = 34;
    return {
      left: px(f.x - half),
      right: px(f.x + half),
      top: py(-(f.y + f.def.stats.height)),
      bottom: py(-f.y),
    };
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
    for (const f of w.f) {
      list.push({ sheet: f.def.id, clip: f.clip, ct: f.ct, x: f.x, y: f.y, z: f.z, facing: f.facing, shadow: 46 });
    }
    for (const d of this.fx.frame(w.tick)) list.push(d);
    this.aftGfx.clear();
    drawAftermath(this.aftGfx, this.aftermath.marks, this.aftermath.particles, w.tick);
    const as = this.aftermath.stats();
    this.stats.marks = as.cracks + as.craters + as.shocks + as.energy;
    this.stats.energy = as.energy;
    this.stats.epics = this.aftermath.epics;
    this.stats.ultimates = this.aftermath.landed.ultimate;
    this.stats.particles = as.dust + as.debris;
    this.stats.evicted = as.evicted;
    this.stats.shakesDropped = this.shakes.dropped;
    this.stats.sprites = this.sprites.draw(list);
    this.stats.effects = this.fx.count;
    this.stats.fighters = livingOf(w, 0).length + livingOf(w, 1).length;
  }
}
