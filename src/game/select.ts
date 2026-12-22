import type { CharacterDef } from '../sim/types.ts';
import { buildTeam, TEAM_SIZES } from '../characters/team.ts';
import { BLOCKED_REASON, BLOCKED_SHORT } from '../characters/plan.ts';
import { SpriteSheet } from './sprite-sheet.ts';

/** One roster entry as the select screen sees it: its definition, its art, and whether it can be fought with. */
export interface FighterEntry {
  def: CharacterDef;
  sheet: SpriteSheet | null;
  /** Null when usable; otherwise the reason it is locked (missing art, failed validation). */
  unavailable: string | null;
}

/** A planned fighter that cannot be chosen yet. Shown after the playable entries, never selectable. */
export interface LockedSlot {
  readonly id: string;
  readonly name: string;
  readonly franchise: string;
  readonly batch: number;
}

export interface SelectDeps {
  root: HTMLElement;
  entries: readonly FighterEntry[];
  /** Planned slots not yet playable. Optional; defaults to none. */
  locked?: readonly LockedSlot[];
  /** Called once both sides are chosen. Each side lists its fighter ids in fight order. */
  onFight: (teams: { p1: string[]; cpu: string[] }) => void;
}

/** Display ceilings for the stat bars. Fixed across the roster so two fighters compare fairly. */
const BAR = { walk: 2.4, run: 4.2, jump: 11, reach: 200, weight: 1.4 } as const;

type Phase = 'player' | 'cpu';

/**
 * Character select: a grid of portraits, a live preview, stats, style text, and one team strip per side.
 * Player 1 picks first, then the CPU. Keyboard: arrows move, Enter or Space confirms, Esc steps back.
 * Mouse: click a portrait to confirm it. The screen only chooses ids; it never touches the simulation.
 */
export class CharacterSelect {
  private phase: Phase = 'player';
  private cursor = 0;
  private player: string | null = null;
  private cpu: string | null = null;
  private raf = 0;
  private readonly t0 = performance.now();
  private readonly cards: HTMLElement[] = [];
  private readonly portraits: { canvas: HTMLCanvasElement; entry: FighterEntry | null }[] = [];
  private readonly previewCanvas: HTMLCanvasElement;
  private readonly previewInfo: HTMLElement;
  private readonly header: HTMLElement;
  private readonly teams: { p1: HTMLElement; cpu: HTMLElement };
  /** Team size per side, 1 to 6. Chosen with the buttons or the number keys (Shift + number for the CPU). */
  private sizes: { p1: number; cpu: number } = { p1: 1, cpu: 1 };
  private readonly onKey = (e: KeyboardEvent): void => this.key(e);
  private readonly locked: readonly LockedSlot[];

  constructor(private readonly deps: SelectDeps) {
    const { root, entries } = deps;
    this.locked = deps.locked ?? [];
    const cols = Math.min(4, entries.length + this.locked.length + 1);
    root.innerHTML = `
      <section class="select" aria-label="Character select">
        <header class="sel-head"></header>
        <div class="sel-body">
          <div class="sel-grid" style="--cols:${cols}"></div>
          <aside class="sel-side">
            <canvas class="sel-preview" width="360" height="300"></canvas>
            <div class="sel-info"></div>
          </aside>
        </div>
        <footer class="sel-teams">
          <div class="team" data-side="p1"><h3>PLAYER 1 TEAM <span class="sizes" data-side="p1"></span></h3><div class="slots"></div></div>
          <div class="team" data-side="cpu"><h3>CPU TEAM <span class="sizes" data-side="cpu"></span></h3><div class="slots"></div></div>
        </footer>
        <p class="sel-keys">← → move · Enter / click choose · Esc back · 1–6 your team size · Shift + 1–6 CPU team size</p>
      </section>`;
    const q = <T extends HTMLElement>(s: string): T => {
      const el = root.querySelector<T>(s);
      if (!el) throw new Error(`Select screen missing ${s}`);
      return el;
    };
    this.header = q('.sel-head');
    this.previewCanvas = q<HTMLCanvasElement>('.sel-preview');
    this.previewInfo = q('.sel-info');
    this.teams = { p1: q('.team[data-side="p1"] .slots'), cpu: q('.team[data-side="cpu"] .slots') };
    for (const side of ['p1', 'cpu'] as const) {
      const row = q(`.sizes[data-side="${side}"]`);
      for (const n of TEAM_SIZES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'size';
        b.dataset.n = String(n);
        b.textContent = String(n);
        b.setAttribute('aria-label', `${side === 'p1' ? 'Your' : 'CPU'} team of ${n}`);
        b.addEventListener('click', () => this.setSize(side, n));
        row.append(b);
      }
    }

    const grid = q('.sel-grid');
    entries.forEach((entry, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.style.setProperty('--c', entry.def.colors.main);
      const locked = entry.unavailable !== null;
      card.disabled = false;
      card.setAttribute('aria-disabled', String(locked));
      const canvas = document.createElement('canvas');
      canvas.width = 180;
      canvas.height = 190;
      canvas.className = 'portrait';
      card.append(canvas);
      card.insertAdjacentHTML(
        'beforeend',
        `<b>${entry.def.name}</b><span class="src">${entry.def.source.title}</span><em>${entry.def.role}</em>${locked ? `<i class="lock">${entry.unavailable}</i>` : ''}`,
      );
      card.addEventListener('click', () => {
        this.cursor = i;
        this.confirm();
      });
      card.addEventListener('mouseenter', () => this.focus(i));
      grid.append(card);
      this.cards.push(card);
      this.portraits.push({ canvas, entry });
    });
    // Planned slots: visible, dimmed, labelled, and never selectable.
    this.locked.forEach((slot, j) => {
      const i = entries.length + j;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card locked';
      card.style.setProperty('--c', '#5a5670');
      card.setAttribute('aria-disabled', 'true');
      card.setAttribute('aria-label', `${slot.name}, locked: ${BLOCKED_SHORT.toLowerCase()}`);
      const canvas = document.createElement('canvas');
      canvas.width = 180;
      canvas.height = 190;
      canvas.className = 'portrait';
      card.append(canvas);
      card.insertAdjacentHTML(
        'beforeend',
        `<b>${slot.name}</b><span class="src">${slot.franchise}</span><em>Batch ${slot.batch}</em><i class="lock">${BLOCKED_SHORT}</i>`,
      );
      card.addEventListener('click', () => {
        this.cursor = i;
        this.confirm();
      });
      card.addEventListener('mouseenter', () => this.focus(i));
      grid.append(card);
      this.cards.push(card);
      this.portraits.push({ canvas, entry: null });
    });
    if (entries.length > 0) {
      // The CPU phase adds a random option after the roster.
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card random';
      card.style.setProperty('--c', '#9a94c8');
      card.insertAdjacentHTML('beforeend', '<b>RANDOM</b><span class="src">CPU only</span><em>Any fighter</em>');
      const randomAt = entries.length + this.locked.length;
      card.addEventListener('click', () => {
        this.cursor = randomAt;
        this.confirm();
      });
      card.addEventListener('mouseenter', () => this.focus(randomAt));
      grid.append(card);
      this.cards.push(card);
      this.portraits.push({ canvas: document.createElement('canvas'), entry: null });
    }
    this.focus(this.firstAvailable());
    this.renderTeams();
  }

  start(): void {
    window.addEventListener('keydown', this.onKey);
    const loop = (): void => {
      this.drawPortraits();
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKey);
    cancelAnimationFrame(this.raf);
    this.deps.root.innerHTML = '';
  }

  private get options(): number {
    return this.deps.entries.length + this.locked.length + (this.phase === 'cpu' ? 1 : 0);
  }

  /** True when option `i` is a planned slot that cannot be chosen yet. */
  private isLocked(i: number): boolean {
    const n = this.deps.entries.length;
    return i >= n && i < n + this.locked.length;
  }

  private firstAvailable(): number {
    const i = this.deps.entries.findIndex((e) => e.unavailable === null);
    return i < 0 ? 0 : i;
  }

  /** Moves the highlight to option `i`, showing its preview and stats. */
  private focus(i: number): void {
    if (i < 0 || i >= this.options) return;
    this.cursor = i;
    this.cards.forEach((c, k) => c.classList.toggle('focus', k === i));
    // The grid scrolls at short heights; keep the highlighted card on screen.
    this.cards[i]?.scrollIntoView({ block: 'nearest' });
    this.cards.forEach((c, k) => c.classList.toggle('chosen', this.isChosen(k)));
    this.renderHeader();
    this.renderInfo();
  }

  private isChosen(i: number): boolean {
    const e = this.deps.entries[i];
    if (!e) return false;
    return e.def.id === this.player || e.def.id === this.cpu;
  }

  /** Team size for one side. Changing it updates the strips and the buttons; it never starts a match. */
  private setSize(side: 'p1' | 'cpu', n: number): void {
    this.sizes = { ...this.sizes, [side]: n };
    this.renderTeams();
  }

  private key(e: KeyboardEvent): void {
    const cols = Math.min(4, this.options);
    let handled = true;
    if (/^Digit[1-6]$/.test(e.code)) {
      this.setSize(e.shiftKey ? 'cpu' : 'p1', Number(e.code.slice(5)));
      e.preventDefault();
      return;
    }
    switch (e.code) {
      case 'ArrowLeft': this.focus(Math.max(0, this.cursor - 1)); break;
      case 'ArrowRight': this.focus(Math.min(this.options - 1, this.cursor + 1)); break;
      case 'ArrowUp': this.focus(Math.max(0, this.cursor - cols)); break;
      case 'ArrowDown': this.focus(Math.min(this.options - 1, this.cursor + cols)); break;
      case 'Enter':
      case 'Space':
      case 'NumpadEnter': this.confirm(); break;
      case 'Escape': this.back(); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  }

  private confirm(): void {
    if (this.isLocked(this.cursor)) return;
    const entry = this.deps.entries[this.cursor];
    if (this.phase === 'player') {
      if (!entry || entry.unavailable) return;
      this.player = entry.def.id;
      this.phase = 'cpu';
      this.focus(this.firstAvailable());
      this.renderTeams();
      return;
    }
    let cpu: string;
    if (!entry) {
      const pool = this.deps.entries.filter((x) => x.unavailable === null);
      cpu = pool[Math.floor(Math.random() * pool.length)]!.def.id;
    } else {
      if (entry.unavailable) return;
      cpu = entry.def.id;
    }
    this.cpu = cpu;
    this.renderTeams();
    this.deps.onFight(this.teamsForFight(cpu));
  }

  private back(): void {
    if (this.phase === 'cpu') {
      this.phase = 'player';
      this.cpu = null;
      this.focus(this.deps.entries.findIndex((e) => e.def.id === this.player));
      this.renderTeams();
    }
  }

  private renderHeader(): void {
    const name = (id: string | null): string => (id ? this.deps.entries.find((e) => e.def.id === id)!.def.name : '—');
    const p1 = name(this.player);
    const cpu = this.cpu ? name(this.cpu) : this.phase === 'cpu' ? 'CHOOSING' : '—';
    const step = this.phase === 'player' ? 'PLAYER 1: CHOOSE YOUR FIGHTER' : 'CPU: CHOOSE THEIR FIGHTER';
    this.header.innerHTML = `<h2>${step}</h2><div class="versus"><span class="${this.phase === 'player' ? 'active' : ''}">P1 ${p1}</span><i>VS</i><span class="${this.phase === 'cpu' ? 'active' : ''}">CPU ${cpu}</span></div>`;
  }

  /** Playable ids, in roster order: the pool that team members are drawn from. */
  private pool(): string[] {
    return this.deps.entries.filter((e) => e.unavailable === null).map((e) => e.def.id);
  }

  /** Both sides' fighter ids for a match. The lead of each side is the chosen fighter. */
  private teamsForFight(cpu: string): { p1: string[]; cpu: string[] } {
    const pool = this.pool();
    return { p1: buildTeam(this.player!, this.sizes.p1, pool), cpu: buildTeam(cpu, this.sizes.cpu, pool) };
  }

  private renderTeams(): void {
    const entries = this.deps.entries;
    const pool = this.pool();
    const fill = (el: HTMLElement, ids: string[], side: 'p1' | 'cpu', size: number): void => {
      const slots = Array.from({ length: 6 }, (_, i) => {
        const id = ids[i];
        if (id) {
          const def = entries.find((e) => e.def.id === id)!.def;
          return `<div class="slot filled" style="--c:${def.colors.main}"><b>${def.name}</b></div>`;
        }
        const pending = i === ids.length && side === 'cpu' && this.phase === 'cpu' ? 'pending' : '';
        return `<div class="slot ${pending}" title="Team slot ${i + 1} of ${size}"><span>${i < size ? '—' : 'OPEN'}</span></div>`;
      });
      el.innerHTML = slots.join('');
    };
    const p1Ids = this.player && pool.length ? buildTeam(this.player, this.sizes.p1, pool) : [];
    const cpuIds = this.cpu && pool.length ? buildTeam(this.cpu, this.sizes.cpu, pool) : [];
    fill(this.teams.p1, p1Ids, 'p1', this.sizes.p1);
    fill(this.teams.cpu, cpuIds, 'cpu', this.sizes.cpu);
    for (const side of ['p1', 'cpu'] as const) {
      const row = this.deps.root.querySelector<HTMLElement>(`.sizes[data-side="${side}"]`);
      row?.querySelectorAll<HTMLButtonElement>('button.size').forEach((b) => {
        const on = Number(b.dataset.n) === this.sizes[side];
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
    this.renderHeader();
  }

  private renderInfo(): void {
    const entry = this.deps.entries[this.cursor];
    if (this.isLocked(this.cursor)) {
      const slot = this.locked[this.cursor - this.deps.entries.length]!;
      this.previewInfo.innerHTML = `
        <div class="head" style="--c:#5a5670">
          <h3>${slot.name}</h3>
          <p class="src">${slot.franchise} · planned, batch ${slot.batch}</p>
        </div>
        <p class="lock">${BLOCKED_REASON}</p>`;
      return;
    }
    if (!entry) {
      this.previewInfo.innerHTML = `<h3>RANDOM</h3><p class="style">The CPU fights as a random available fighter.</p>`;
      return;
    }
    this.previewInfo.innerHTML = '';
    const d = entry.def;
    const bars: [string, number, number, string][] = [
      ['WALK', d.stats.walk, BAR.walk, d.stats.walk.toFixed(1)],
      ['RUN', d.stats.run, BAR.run, d.stats.run.toFixed(1)],
      ['JUMP', d.stats.jump, BAR.jump, d.stats.jump.toFixed(1)],
      ['REACH', d.ai.range, BAR.reach, String(d.ai.range)],
      ['WEIGHT', d.stats.weight, BAR.weight, d.stats.weight.toFixed(2)],
    ];
    const guide = d.guide.map((g) => `<li><kbd>${g.input}</kbd><b>${g.name}</b><span>${g.note}</span></li>`).join('');
    this.previewInfo.innerHTML = `
      <div class="head" style="--c:${d.colors.main}">
        <h3>${d.name}<small>${d.fullName}</small></h3>
        <p class="epithet">${d.epithet}</p>
        <p class="src">${d.source.original ? 'Original character' : `From ${d.source.title}`} · ${d.role}</p>
      </div>
      <p class="style"><b>${d.style}</b> ${d.bio}</p>
      <div class="stats">${bars
        .map(([label, v, max, shown]) => `<div><span>${label}</span><div class="bar"><i style="width:${Math.min(100, (v / max) * 100).toFixed(0)}%"></i></div><em>${shown}</em></div>`)
        .join('')}</div>
      <p class="mech"><b>${d.mechanic.name}</b> ${d.mechanic.text}</p>
      <ul class="guide">${guide}</ul>
      ${entry.unavailable ? `<p class="lock">${entry.unavailable}</p>` : ''}`;
    this.previewInfo.querySelector('.head')?.animate([{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }

  /** Draws every portrait and the preview from the same idle clips the fight uses. */
  private drawPortraits(): void {
    const t = Math.floor((performance.now() - this.t0) / (1000 / 60));
    this.portraits.forEach((p, i) => {
      if (!p.entry?.sheet) return;
      const ctx = p.canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, p.canvas.width, p.canvas.height);
      const focused = i === this.cursor ? 1 : 0;
      const bob = Math.sin(t / 14 + i) * (focused ? 3 : 1);
      p.entry.sheet.draw(ctx, 'idle', t, { x: p.canvas.width / 2, y: p.canvas.height - 14 + bob, scale: focused ? 1.12 : 1, facing: 1 });
    });
    const pe = this.deps.entries[this.cursor];
    const ctx = this.previewCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.previewCanvas.width, this.previewCanvas.height);
    if (this.isLocked(this.cursor)) {
      ctx.fillStyle = '#5a5670';
      ctx.font = '16px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LOCKED', this.previewCanvas.width / 2, this.previewCanvas.height / 2);
      return;
    }
    if (pe?.sheet) {
      pe.sheet.draw(ctx, 'idle', t, { x: this.previewCanvas.width / 2, y: this.previewCanvas.height - 22, scale: 2.1, facing: 1 });
    } else if (!pe) {
      ctx.fillStyle = '#9a94c8';
      ctx.font = '28px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('?', this.previewCanvas.width / 2, this.previewCanvas.height / 2);
    }
  }
}
