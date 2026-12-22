import type { CharacterDef } from '../sim/types.ts';
import type { Fighter, World } from '../sim/world.ts';

/** DOM overlay: bars, timer, round dots, mechanic counters and banners. Reads state; never changes it. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly bars: [HTMLElement, HTMLElement];
  private readonly meters: [HTMLElement, HTMLElement];
  private readonly mech: [HTMLElement, HTMLElement];
  private readonly timer: HTMLElement;
  private readonly rounds: [HTMLElement, HTMLElement];
  private readonly banner: HTMLElement;
  private bannerUntil = 0;

  constructor(root: HTMLElement, a: CharacterDef, b: CharacterDef) {
    this.root = root;
    root.innerHTML = `
      <div class="hud-top">
        <div class="side left">
          <div class="name">${a.name}</div>
          <div class="bar"><div class="hp"></div><div class="ghost"></div></div>
          <div class="meter"><div class="fill"></div></div>
          <div class="mech"></div>
          <div class="rounds"><i></i><i></i></div>
        </div>
        <div class="clock"><div class="time">99</div></div>
        <div class="side right">
          <div class="name">${b.name}</div>
          <div class="bar"><div class="hp"></div><div class="ghost"></div></div>
          <div class="meter"><div class="fill"></div></div>
          <div class="mech"></div>
          <div class="rounds"><i></i><i></i></div>
        </div>
      </div>
      <div class="banner"></div>`;
    const q = (s: string, el: HTMLElement = root): HTMLElement => {
      const x = el.querySelector<HTMLElement>(s);
      if (!x) throw new Error(`HUD missing ${s}`);
      return x;
    };
    const L = q('.side.left'), R = q('.side.right');
    this.bars = [q('.hp', L), q('.hp', R)];
    this.meters = [q('.fill', L), q('.fill', R)];
    this.mech = [q('.mech', L), q('.mech', R)];
    this.timer = q('.time');
    this.rounds = [q('.rounds', L), q('.rounds', R)];
    this.banner = q('.banner');
    for (const el of [...this.bars]) el.style.width = '100%';
  }

  update(w: World, a: CharacterDef, b: CharacterDef, now: number): void {
    const defs = [a, b] as const;
    w.f.forEach((f: Fighter, i) => {
      const max = defs[i]!.stats.hp;
      this.bars[i]!.style.width = `${(f.hp / max) * 100}%`;
      this.meters[i]!.style.width = `${Math.min(100, (f.meter / defs[i]!.mechanic.max) * 100)}%`;
      this.meters[i]!.classList.toggle('full', f.meter >= 300);
      const zones = w.zones.filter((z) => z.owner === f.side).length;
      const label = defs[i]!.mechanic.name;
      this.mech[i]!.textContent = label === 'FUSES' ? `FUSES ${f.fuses}` : `${label} ${zones}`;
      const dots = [...this.rounds[i]!.querySelectorAll('i')];
      dots.forEach((d, k) => d.classList.toggle('won', k < w.wins[i]));
    });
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
