/**
 * Browser smoke test. Runs against a built or preview server and checks the full player path:
 * load, character select (P1, CPU and Random), match start, movement, attacks, a registered hit, HP falling,
 * Escape back to select, and no uncaught page errors.
 *
 *   SMOKE_URL   default http://localhost:4173/
 *   CHROME_PATH optional Chromium executable (otherwise Playwright's bundled browser is used)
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

interface GameView {
  state: { tick: number; f: { def: { id: string }; x: number; hp: number; move: { id: string } | null }[] };
}
const view = (page: Page): Promise<GameView['state'] | null> =>
  page.evaluate(() => {
    const g = (window as unknown as { game?: GameView }).game;
    if (!g?.state) return null;
    return {
      tick: g.state.tick,
      f: g.state.f.map((f) => ({ def: { id: f.def.id }, x: f.x, hp: f.hp, move: f.move ? { id: f.move.id } : null })),
    };
  });

async function waitForFight(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const g = (window as unknown as { game?: { state?: unknown } }).game;
    return !!g?.state;
  }, null, { timeout: 60_000 });
}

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

    // 1. Game loads.
    await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
    await page.waitForSelector('.sel-grid .card:not([aria-disabled="true"])', { timeout: 180_000 });
    check(true, '1. game loads and assets load');

    // 2. Character select appears with the roster and the Random option.
    const cards = await page.$$eval('.sel-grid .card', (els) => els.map((e) => e.querySelector('b')?.textContent ?? ''));
    check(cards.includes('TENKA') && cards.includes('SUMI') && cards.includes('RANDOM'), `2. select shows roster and Random (${cards.join(', ')})`);
    await page.screenshot({ path: join(out, 'select-p1.png') });

    // 3. Player 1 selects Tenka.
    await page.click('.sel-grid .card >> nth=0');
    const header = await page.$eval('.sel-head', (e) => e.textContent ?? '');
    check(header.includes('CPU: CHOOSE'), '3. Player 1 pick moves to CPU pick');

    // 4a. CPU selects Sumi explicitly.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await waitForFight(page);
    let s = await view(page);
    check(s?.f[0]?.def.id === 'tenka' && s?.f[1]?.def.id === 'sumi', '4. CPU pick: match starts with Tenka vs Sumi');

    // 5. Movement.
    await page.waitForTimeout(1500);
    const x0 = (await view(page))!.f[0]!.x;
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction((start) => {
      const g = (window as unknown as { game: { state: { f: { x: number }[] } } }).game;
      return g.state.f[0]!.x > start + 5;
    }, x0, { timeout: 60_000 });
    await page.keyboard.up('ArrowRight');
    s = await view(page);
    check((s?.f[0]?.x ?? 0) > x0 + 5, '5. movement: Player 1 walks forward');
    await page.screenshot({ path: join(out, 'fight.png') });

    // 6 & 7 & 8. Attacks land a hit and HP falls. Walk in until close, then press attacks.
    const hpBefore = s!.f.map((f) => f.hp);
    await page.waitForFunction(() => {
      const st = (window as unknown as { game: { state: { f: { x: number }[] } } }).game.state;
      return Math.abs(st.f[1]!.x - st.f[0]!.x) < 120;
    }, null, { timeout: 60_000 }).catch(() => undefined);
    let landed = false;
    for (let i = 0; i < 12 && !landed; i++) {
      await page.keyboard.press('KeyZ');
      await page.waitForTimeout(350);
      await page.keyboard.press('KeyX');
      await page.waitForTimeout(450);
      const now = await view(page);
      landed = !!now && now.f.some((f, k) => f.hp < hpBefore[k]!);
    }
    s = await view(page);
    const hpAfter = s!.f.map((f) => f.hp);
    check(s!.f.some((f) => f.move !== null) || landed, '6. attack inputs produce attack moves');
    check(landed, `7. a hit registers (HP before ${hpBefore.join('/')}, after ${hpAfter.join('/')})`);
    check(hpAfter.every((h, k) => h <= hpBefore[k]!) && landed, '8. HP decreases correctly and never increases');
    await page.screenshot({ path: join(out, 'after-hit.png') });

    // 9. Escape returns to character select.
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sel-grid .card', { timeout: 30_000 });
    const back = await page.$eval('.sel-head', (e) => e.textContent ?? '');
    check(back.includes('PLAYER 1'), '9. Escape returns to character select');

    // 4b. Random CPU: choose Sumi as Player 1, then the Random card for the CPU.
    await page.click('.sel-grid .card >> nth=1');
    await page.click('.sel-grid .card.random');
    await waitForFight(page);
    s = await view(page);
    const cpuId = s?.f[1]?.def.id;
    // Random draws from every playable fighter (Tenka, Sumi, Ondine, Oren), so accept any of them.
    const playable = ['tenka', 'sumi', 'ondine', 'oren'];
    check(s?.f[0]?.def.id === 'sumi' && playable.includes(cpuId ?? ''), `4b. Random CPU starts a match (CPU = ${cpuId})`);
    await page.waitForTimeout(1200);
    const t1 = (await view(page))!.tick;
    await page.waitForTimeout(1500);
    check((await view(page))!.tick > t1, 'match keeps simulating (CPU and clock run)');

    // 10. No uncaught errors.
    check(errors.length === 0, `10. no uncaught JavaScript errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  } finally {
    await browser.close();
  }
  if (failures.length) {
    console.error(`\n${failures.length} check(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll browser checks passed.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
