/**
 * Browser check for the roster select screen: playable fighters, locked planned slots, and that a locked
 * slot can never start a match. Also takes screenshots of the select screen at two viewport sizes.
 *
 *   SMOKE_URL   default http://localhost:4173/
 *   CHROME_PATH optional Chromium executable
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';

const url = process.env.SMOKE_URL ?? 'http://localhost:4173/';
const out = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(out, { recursive: true });

let passed = 0;
const failures: string[] = [];
const check = (ok: boolean, msg: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (ok) passed++;
  else failures.push(msg);
};

const HEADER = `(() => { const h = document.querySelector('.sel-head h2'); return h ? h.textContent : null; })()`;
const FOCUSED = `(() => { const c = document.querySelector('.sel-grid .card.focus'); return c ? c.textContent : null; })()`;
const PREVIEW = `(() => { const p = document.querySelector('.sel-info'); return p ? p.textContent : ''; })()`;

async function main(): Promise<void> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const errors: string[] = [];
  try {
    for (const [w, h] of [[1600, 900], [1280, 720]] as const) {
      const page: Page = await browser.newPage({ viewport: { width: w, height: h } });
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console: ${m.text()}`);
      });
      await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
      await page.waitForSelector('.sel-grid .card', { timeout: 180_000 });

      const counts = (await page.evaluate(`(() => ({
        all: document.querySelectorAll('.sel-grid .card').length,
        locked: document.querySelectorAll('.sel-grid .card.locked').length,
        lockedDisabled: document.querySelectorAll('.sel-grid .card.locked[aria-disabled="true"]').length,
        playable: document.querySelectorAll('.sel-grid .card:not(.locked):not(.random)').length,
        random: document.querySelectorAll('.sel-grid .card.random').length,
      }))()`)) as { all: number; locked: number; lockedDisabled: number; playable: number; random: number };
      check(counts.playable === 4, `${w}x${h}: four playable fighters (${counts.playable})`);
      check(counts.locked === 10, `${w}x${h}: ten locked planned slots (${counts.locked})`);
      check(counts.lockedDisabled === 10, `${w}x${h}: every locked slot is aria-disabled (${counts.lockedDisabled})`);
      check(counts.random === 1 && counts.all === 15, `${w}x${h}: fifteen cards in total with RANDOM (${counts.all})`);

      // Mouse: clicking a locked card must not start a match.
      // force: Playwright refuses to click aria-disabled elements, so force the pointer click at the card and check the app ignores it.
      await page.click('.sel-grid .card.locked >> nth=0', { force: true });
      await page.waitForTimeout(300);
      const afterClick = (await page.evaluate(HEADER)) as string;
      check(afterClick.includes('PLAYER 1'), `${w}x${h}: clicking a locked slot does not advance (header "${afterClick}")`);
      const info = (await page.evaluate(PREVIEW)) as string;
      check(info.includes('no licence'), `${w}x${h}: locked preview gives the reason`);

      // Keyboard: arrow onto a locked card and press Enter.
      // Reset the cursor by hovering (focus only). A click would confirm the card in this phase.
      await page.hover('.sel-grid .card >> nth=0');
      const phaseBefore = (await page.evaluate(HEADER)) as string;
      // Four playable originals come first (Tenka, Sumi, Ondine, Oren), so the first locked slot is the fifth card.
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
      const focused = (await page.evaluate(FOCUSED)) as string;
      check(focused !== null && focused.includes('Goku'), `${w}x${h}: arrow keys reach the first locked slot (${focused?.slice(0, 20)})`);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      const afterKey = (await page.evaluate(HEADER)) as string;
      check(afterKey === phaseBefore && afterKey !== null, `${w}x${h}: Enter on a locked slot does not advance ("${phaseBefore}" -> "${afterKey}")`);

      // Screenshot with a locked slot focused, so the preview and the dimmed cards are both in frame.
      await page.screenshot({ path: join(out, `roster-select-${w}x${h}.png`) });

      // A playable fighter still works end to end.
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      const cpuPhase = (await page.evaluate(HEADER)) as string;
      check(cpuPhase.includes('CPU'), `${w}x${h}: a playable fighter still advances to the CPU choice`);
      await page.close();
    }
    check(errors.length === 0, `no uncaught JavaScript errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  } finally {
    await browser.close();
  }
  console.log(`\n${passed} checks passed, ${failures.length} failed.`);
  if (failures.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
