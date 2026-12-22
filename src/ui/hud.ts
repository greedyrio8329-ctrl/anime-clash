import type { CharacterDef } from '../sim/types.ts';
import { leaderOf } from '../sim/control.ts';
import type { World } from '../sim/world.ts';

const TEAM_COLOR = ['#5ad8ff', '#ff6f6f'] as const;

interface Panel {
  bar: HTMLElement;
  meter: HTMLElement;
  mech: HTMLElement;
  rounds: HTMLElement;
  members: HTMLElement[];
  rows: HTMLElement | null;
}

/**
 * DOM overlay: team health, the lead's meter and mechanic counter, timer, round dots and banners. In a
 * one-vs-one match this is the original two-bar layout. In team matches each side also lists its fighters
 * with their own health, the player's fighter is marked, and knocked-out fighters are dimmed.
 * Reads state; never changes it.
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly panels: [Panel, Panel];
  private readonly sides: readonly (readonly CharacterDef[])[];
  private readonly timer: HTMLElement;
  private readonly banner: HTMLElement;
  private bannerUntil = 0;

  constructor(root: HTMLElement, sides: readonly (readonly CharacterDef[])[]) {
    this.root = root;
    this.sides = sides;
    root.innerHTML = `
      <div class="hud-top">
        ${panelHtml(0, sides[0]!)}
        <div class="clock"><div class="time">99</div></div>
        ${panelHtml(1, sides[1]!)}
      </div>
      <div class="banner"></div>`;
    const q = (s: string, el: HTMLElement = root): HTMLElement => {
      const x = el.querySelector<HTMLElement>(s);
      if (!x) throw new Error(`HUD missing ${s}`);
      return x;
    };
    const L = q('.side.left'), R = q('.side.right');
    this.panels = [readPanel(q, L), readPanel(q, R)];
    this.timer = q('.time');
    this.banner = q('.banner');
    for (const p of this.panels) p.bar.style.width = '100%';
  }

  update(w: World, now: number): void {
    for (const side of [0, 1] as const) {
      const p = this.panels[side];
      const defs = this.sides[side]!;
      const members = w.f.filter((f) => f.side === side);
      const maxHp = defs.reduce((s, d) => s + d.stats.hp, 0);
      const hp = members.reduce((s, f) => s + Math.max(0, f.hp), 0);
      p.bar.style.width = `${(hp / maxHp) * 100}%`;
      const lead = leaderOf(w, side) ?? members[0]!;
      const leadDef = lead.def;
      p.meter.style.width = `${Math.min(100, (lead.meter / leadDef.mechanic.max) * 100)}%`;
      p.meter.classList.toggle('full', lead.meter >= 300);
      const zones = w.zones.filter((z) => z.owner === side).length;
      const label = leadDef.mechanic.name;
      p.mech.textContent = label === 'FUSES' ? `FUSES ${lead.fuses}` : `${label} ${zones}`;
      [...p.rounds.querySelectorAll('i')].forEach((d, k) => d.classList.toggle('won', k < w.wins[side]));
      p.members.forEach((row, k) => {
        const f = members[k];
        if (!f) return;
        const frac = Math.max(0, Math.min(1, f.hp / f.def.stats.hp));
        const fill = row.querySelector<HTMLElement>('.mhp');
        if (fill) fill.style.width = `${frac * 100}%`;
        row.classList.toggle('ko', f.state === 'ko');
        row.classList.toggle('primary', f.player);
      });
    }
    this.timer.textContent = String(Math.max(0, Math.ceil(w.timer / 60)));
    if (now > this.bannerUntil) this.banner.textContent = '';
  }

  say(text: string, ms: number, now: number): void {
    this.banner.textContent = text;
    this.bannerUntil = now + ms;
  }

  dispose(): void {
    this.root.innerHTML = '';
  }
}

function panelHtml(side: 0 | 1, defs: readonly CharacterDef[]): string {
  const title = defs.length === 1 ? defs[0]!.name : `${side === 0 ? 'YOUR TEAM' : 'CPU TEAM'} · ${defs.length}`;
  const rows = defs.length > 1
    ? `<ul class="members">${defs.map((d, k) => `<li class="mem" data-slot="${k}" style="--c:${TEAM_COLOR[side]}" title="${d.name}"><span class="mname">${d.name}</span><span class="mbar"><span class="mhp"></span></span></li>`).join('')}</ul>`
    : '';
  const cls = side === 0 ? 'left' : 'right';
  return `<div class="side ${cls}" data-side="${side}">
          <div class="name" style="color:${TEAM_COLOR[side]}" title="${title}">${title}</div>
          <div class="bar"><div class="hp"></div><div class="ghost"></div></div>
          <div class="meter"><div class="fill"></div></div>
          <div class="mech"></div>
          <div class="rounds"><i></i><i></i></div>
          ${rows}
        </div>`;
}

function readPanel(q: (s: string, el?: HTMLElement) => HTMLElement, el: HTMLElement): Panel {
  return {
    bar: q('.hp', el),
    meter: q('.fill', el),
    mech: q('.mech', el),
    rounds: q('.rounds', el),
    members: [...el.querySelectorAll<HTMLElement>('.mem')],
    rows: el.querySelector<HTMLElement>('.members'),
  };
}
