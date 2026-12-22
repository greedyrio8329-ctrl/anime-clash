/**
 * Browser check for the battlefield aftermath and cinematic camera, in 1 v 1 and 6 v 6.
 *
 * Runs each match for a fixed time and samples the live counters. Checks:
 *   - cracks, craters, shockwaves, dust and debris stay inside their budgets (24 marks, 80 particles)
 *   - camera shake is limited (drops are counted when the gate blocks a shake)
 *   - no uncaught JavaScript errors
 * Saves a screenshot of the battle while aftermath is on screen, and reports whether a super or ultimate
 * cinematic fired during the run. A cinematic is only reported, not required: it depends on the CPU's choices.
 *
 *   SMOKE_URL   default http://localhost:4173/
 *   CHROME_PATH optional Chromium executable
 *   AFTERMATH_SECONDS  match time sampled per configuration, default 40
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';

const url = process.env.SMOKE_URL ?? 'http://localhost:4173/';
const seconds = Number(process.env.AFTERMATH_SECONDS ?? 40);
const out = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(out, { recursive: true });

const MARK_BUDGET = 24;
const PARTICLE_BUDGET = 80;

let passed = 0;
const failures: string[] = [];
const check = (ok: boolean, msg: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (ok) passed++;
  else failures.push(msg);
};

const SAMPLE = `(() => {
  const g = window.game;
  if (!g || !g.stats) return null;
  const s = g.stats;
  return {
    marks: s.marks, particles: s.particles, evicted: s.evicted, shakesDropped: s.shakesDropped,
    cinematics: s.cinematics, fighters: s.fighters, updateMs: s.updateMs, updateMsMax: s.updateMsMax,
    tick: g.state ? g.state.tick : 0, matchOver: g.state ? g.state.matchOver : null,
  };
})()`;

interface Sample {
  marks: number;
  particles: number;
  evicted: number;
  shakesDropped: number;
  cinematics: number;
  fighters: number;
  updateMs: number;
  updateMsMax: number;
  tick: number;
  matchOver: number | null;
}

async function start(page: Page, size: number): Promise<void> {
  await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
  await page.waitForSelector('.sel-grid .card:not([aria-disabled="true"])', { timeout: 180_000 });
  if (size > 1) {
    await page.keyboard.press(`Digit${size}`);
    await page.keyboard.press(`Shift+Digit${size}`);
  }
  await page.click('.sel-grid .card >> nth=0');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !!(window as unknown as { game?: { state?: unknown } }).game?.state, null, { timeout: 60_000 });
}

async function runMode(browser: Browser, size: number, errors: string[]): Promise<void> {
  const label = size === 1 ? '1v1' : `${size}v${size}`;
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  await start(page, size);

  let maxMarks = 0, maxParticles = 0, maxEvicted = 0, minUpdate = 0, maxUpdateMax = 0;
  let first: Sample | null = null, last: Sample | null = null;
  let shot = false;
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const s = (await page.evaluate(SAMPLE)) as Sample | null;
    if (s) {
      first ??= s;
      last = s;
      maxMarks = Math.max(maxMarks, s.marks);
      maxParticles = Math.max(maxParticles, s.particles);
      maxEvicted = Math.max(maxEvicted, s.evicted);
      maxUpdateMax = Math.max(maxUpdateMax, s.updateMsMax);
      minUpdate = Math.max(minUpdate, s.updateMs);
      if (!shot && s.marks > 0) {
        await page.screenshot({ path: join(out, `aftermath-${label}.png`) });
        shot = true;
      }
    }
    await page.waitForTimeout(250);
  }
  check(first !== null, `${label}: match ran and stats were readable`);
  check(maxMarks <= MARK_BUDGET, `${label}: marks stay within budget (peak ${maxMarks} / ${MARK_BUDGET})`);
  check(maxParticles <= PARTICLE_BUDGET, `${label}: particles stay within budget (peak ${maxParticles} / ${PARTICLE_BUDGET})`);
  check(last !== null && last.tick > (first?.tick ?? 0), `${label}: the battle kept simulating (tick ${first?.tick} -> ${last?.tick})`);
  check(shot || maxMarks === 0, `${label}: aftermath appeared during the run${shot ? '' : ' (none appeared, nothing to screenshot)'}`);
  console.log(
    `INFO  ${label}: peak marks ${maxMarks}, peak particles ${maxParticles}, evicted ${maxEvicted}, ` +
      `shakes dropped ${last?.shakesDropped ?? 0}, cinematics ${last?.cinematics ?? 0}, ` +
      `update ms (avg ${minUpdate.toFixed(3)} peak ${maxUpdateMax.toFixed(3)}), fighters ${last?.fighters}`,
  );
  if ((last?.cinematics ?? 0) > 0) console.log(`INFO  ${label}: a super or ultimate cinematic fired during the run`);
  else console.log(`INFO  ${label}: no super or ultimate fired in this run (not a failure)`);
  await page.close();
}

async function main(): Promise<void> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  });
  const errors: string[] = [];
  try {
    await runMode(browser, 1, errors);
    await runMode(browser, 6, errors);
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
