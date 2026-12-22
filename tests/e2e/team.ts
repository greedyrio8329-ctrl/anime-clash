/**
 * Browser check for team battles. Sets both teams to six fighters from the select screen, starts the match, and
 * checks that twelve fighters are live and simulating, that the E key switches the player's fighter, and that the
 * page raises no uncaught errors. Also records performance numbers from the in-game monitor.
 *
 *   SMOKE_URL   default http://localhost:4173/
 *   CHROME_PATH optional Chromium executable
 *
 * Exits non-zero on any failed check. Screenshots go to tests/e2e/output/.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';

const url = process.env.SMOKE_URL ?? 'http://localhost:4173/';
const out = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(out, { recursive: true });

const failures: string[] = [];
const check = (ok: boolean, msg: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures.push(msg);
};

interface Snap {
  tick: number;
  f: { side: number; player: boolean; hp: number; state: string }[];
  stats: { fps: number; sprites: number; effects: number; fighters: number; tickMs: number; tickMsMax: number };
}
const snap = (page: Page): Promise<Snap | null> =>
  page.evaluate(() => {
    const g = (window as unknown as { game?: { state?: any; stats?: any } }).game;
    if (!g?.state) return null;
    return {
      tick: g.state.tick,
      f: g.state.f.map((f: any) => ({ side: f.side, player: !!f.player, hp: f.hp, state: f.state })),
      stats: { ...g.stats },
    };
  });

async function main(): Promise<void> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  });
  const errors: string[] = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });

    await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
    await page.waitForSelector('.sel-grid .card:not([aria-disabled="true"])', { timeout: 180_000 });

    // Team sizes: 6 for Player 1 (1-6 keys), 6 for the CPU (Shift + 6).
    await page.keyboard.press('Digit6');
    await page.keyboard.press('Shift+Digit6');
    const sizes = await page.$$eval('.sizes button.size.on, .sizes button.size[aria-pressed="true"]', (els) =>
      els.map((e) => (e as HTMLElement).dataset.n),
    );
    check(sizes.length === 2 && sizes.every((n) => n === '6'), `1. both team sizes set to 6 (buttons on: ${sizes.join(',') || 'none'})`);
    await page.screenshot({ path: join(out, 'team-select.png') });

    // Pick fighters: Player 1 Tenka, CPU Sumi. The team fills from the roster.
    await page.click('.sel-grid .card >> nth=0');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !!(window as unknown as { game?: { state?: unknown } }).game?.state, null, { timeout: 60_000 });
    await page.waitForTimeout(800);

    let s = await snap(page);
    const live = s?.f.filter((f) => f.hp > 0).length ?? 0;
    check((s?.f.length ?? 0) === 12, `2. twelve fighters created (got ${s?.f.length ?? 0})`);
    check(live === 12, `3. all twelve fighters alive at start (got ${live})`);
    check(s?.f.filter((f) => f.side === 0).length === 6 && s?.f.filter((f) => f.side === 1).length === 6, '4. six fighters per side');
    check(s?.f.filter((f) => f.player).length === 1 && s?.f.find((f) => f.player)?.side === 0, '5. exactly one player fighter, on side 0');

    // Switching: the primary moves on E.
    const before = s?.f.findIndex((f) => f.player) ?? -1;
    // The press is delivered on the next simulation tick, which can take a moment on a slow machine, so poll.
    await page.keyboard.press('KeyE');
    let after = before;
    for (let i = 0; i < 30 && after === before; i++) {
      await page.waitForTimeout(100);
      s = await snap(page);
      after = s?.f.findIndex((f) => f.player) ?? -1;
    }
    check(after !== -1 && after !== before, `6. E switches the primary fighter (${before} -> ${after})`);

    // Let the team fight for a while and watch the clock and the monitor.
    const t0 = (await snap(page))?.tick ?? 0;
    let minTick = Infinity, maxTickMs = 0;
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(1000);
      const v = await snap(page);
      if (v) {
        minTick = Math.min(minTick, v.tick);
        maxTickMs = Math.max(maxTickMs, v.stats.tickMsMax);
      }
    }
    s = await snap(page);
    // The clock must move. The rate depends on the machine (headless software rendering is slow), so only a minimum is checked.
    check((s?.tick ?? 0) > t0 + 10, `7. the battle keeps simulating (tick ${t0} -> ${s?.tick})`);
    check((s?.stats.fighters ?? 0) <= 12, `8. live fighter count stays within 12 (${s?.stats.fighters})`);
    check((s?.stats.effects ?? 0) <= 120, `9. effects stay within the 120 cap (${s?.stats.effects})`);
    console.log(
      `INFO  performance: fps=${s?.stats.fps} sprites=${s?.stats.sprites} effects=${s?.stats.effects} ` +
        `fighters=${s?.stats.fighters} tickMs=${s?.stats.tickMs?.toFixed(3)} tickMsMax=${maxTickMs.toFixed(3)}`,
    );
    await page.screenshot({ path: join(out, 'team-fight.png') });

    check(errors.length === 0, `10. no uncaught JavaScript errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  } finally {
    await browser.close();
  }
  if (failures.length) {
    console.error(`\n${failures.length} check(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll team browser checks passed.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
