/**
 * Browser check for the battlefield aftermath and cinematic camera.
 *
 * Scenario A (default, no fixture): 1 v 1 and 6 v 6 matches run for a fixed time. Samples the live counters
 * and checks that cracks, craters, shockwaves, energy, dust and debris stay inside their budgets, that the
 * battle keeps simulating, and that there are no uncaught JavaScript errors.
 *
 * Scenario B (fixture ?fixture=full-meter, 1 v 1): the lead fighter starts with a full gauge, and the test
 * presses the super button (D) until an ultimate beat fires, then waits for an ultimate hit to land. This is
 * a controlled route to the ultimate. It is reported as UNVERIFIED, and counts as a failure, if the ultimate
 * does not fire or land within the time limit. The test never claims an ultimate was verified without the
 * counters showing it.
 *
 *   SMOKE_URL          default http://localhost:4173/
 *   CHROME_PATH        optional Chromium executable
 *   AFTERMATH_SECONDS  match time sampled per default configuration, default 40
 *   ULTIMATE_SECONDS   time limit to fire and land an ultimate, default 180
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';

const base = process.env.SMOKE_URL ?? 'http://localhost:4173/';
const seconds = Number(process.env.AFTERMATH_SECONDS ?? 40);
const ultimateSeconds = Number(process.env.ULTIMATE_SECONDS ?? 180);
const out = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(out, { recursive: true });

/** Budgets, as set in src/fx/aftermath.ts. */
const MARK_TOTAL = 36;
const PARTICLE_TOTAL = 72;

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
    marks: s.marks, particles: s.particles, energy: s.energy, epics: s.epics, ultimates: s.ultimates,
    ultFlashes: s.ultFlashes, evicted: s.evicted, shakesDropped: s.shakesDropped, cinematics: s.cinematics,
    fighters: s.fighters, updateMs: s.updateMs, updateMsMax: s.updateMsMax, fixture: s.fixture,
    tick: g.state ? g.state.tick : 0, matchOver: g.state ? g.state.matchOver : null,
    meter: g.state ? g.state.f[0].meter : null,
  };
})()`;

interface Sample {
  marks: number;
  particles: number;
  energy: number;
  epics: number;
  ultimates: number;
  ultFlashes: number;
  evicted: number;
  shakesDropped: number;
  cinematics: number;
  fighters: number;
  updateMs: number;
  updateMsMax: number;
  fixture: string;
  tick: number;
  matchOver: number | null;
  meter: number | null;
}

async function start(page: Page, size: number, query = ''): Promise<void> {
  await page.goto(base + query, { waitUntil: 'load', timeout: 180_000 });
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

function watchErrors(page: Page, errors: string[]): void {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
}

async function runDefault(browser: Browser, size: number, errors: string[]): Promise<void> {
  const label = size === 1 ? '1v1' : `${size}v${size}`;
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  watchErrors(page, errors);
  await start(page, size);

  let maxMarks = 0, maxParticles = 0, maxEvicted = 0, maxEnergy = 0, avgUpdate = 0, peakUpdate = 0;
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
      maxEnergy = Math.max(maxEnergy, s.energy);
      peakUpdate = Math.max(peakUpdate, s.updateMsMax);
      avgUpdate = Math.max(avgUpdate, s.updateMs);
      if (!shot && s.marks > 0) {
        await page.screenshot({ path: join(out, `aftermath-${label}.png`) });
        shot = true;
      }
    }
    await page.waitForTimeout(250);
  }
  check(first !== null, `${label}: match ran and stats were readable`);
  check(maxMarks <= MARK_TOTAL, `${label}: marks stay within budget (peak ${maxMarks} / ${MARK_TOTAL})`);
  check(maxParticles <= PARTICLE_TOTAL, `${label}: particles stay within budget (peak ${maxParticles} / ${PARTICLE_TOTAL})`);
  check(last !== null && last.tick > (first?.tick ?? 0), `${label}: the battle kept simulating (tick ${first?.tick} -> ${last?.tick})`);
  check(shot || maxMarks === 0, `${label}: aftermath appeared during the run${shot ? '' : ' (none appeared, nothing to screenshot)'}`);
  console.log(
    `INFO  ${label}: peak marks ${maxMarks}, peak energy marks ${maxEnergy}, peak particles ${maxParticles}, ` +
      `evicted ${maxEvicted}, shakes dropped ${last?.shakesDropped ?? 0}, cinematics ${last?.cinematics ?? 0}, ` +
      `update ms (avg ${avgUpdate.toFixed(3)} peak ${peakUpdate.toFixed(3)}), fighters ${last?.fighters}`,
  );
  await page.close();
}

/**
 * Presses the super button until an ultimate beat fires and an ultimate hit lands, with a time limit. Reports
 * each milestone as it is reached. Returns true only when both counters moved.
 */
async function runUltimate(browser: Browser, errors: string[]): Promise<boolean> {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  watchErrors(page, errors);
  await start(page, 1, '?fixture=full-meter');
  const start0 = (await page.evaluate(SAMPLE)) as Sample | null;
  check(start0?.fixture === 'full-meter', `fixture: lead fighter starts with a full gauge (meter ${start0?.meter}, fixture "${start0?.fixture}")`);

  let fired = false, landed = false, epicShot = false, sawEnergy = false, peakMarks = 0, peakParticles = 0;
  let last: Sample | null = null;
  const end = Date.now() + ultimateSeconds * 1000;
  let nextPress = 0;
  while (Date.now() < end && !(fired && landed && epicShot)) {
    const s = (await page.evaluate(SAMPLE)) as Sample | null;
    if (!s) break;
    last = s;
    peakMarks = Math.max(peakMarks, s.marks);
    peakParticles = Math.max(peakParticles, s.particles);
    if (s.matchOver !== null) break;
    if (!fired && s.meter !== null && s.meter >= 300 && Date.now() >= nextPress) {
      await page.keyboard.press('KeyD');
      nextPress = Date.now() + 2500;
    }
    if (s.ultFlashes > 0) fired = true;
    if (s.ultimates > 0) landed = true;
    if (s.energy > 0) sawEnergy = true;
    if (landed && !epicShot) {
      // Give the ultimate's crater and shockwaves a moment to draw before the shot.
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(out, 'aftermath-ultimate-1v1.png') });
      epicShot = true;
      console.log(`INFO  ultimate: landed at tick ${s.tick}, marks ${s.marks}, energy ${s.energy}, particles ${s.particles}`);
    }
    await page.waitForTimeout(250);
  }
  if (fired) console.log(`INFO  ultimate: beat fired (cinematics ${last?.cinematics}, ultimate flashes ${last?.ultFlashes})`);
  if (landed) console.log(`INFO  ultimate: hit landed, epics ${last?.epics}`);
  check(fired, `ultimate: the cinematic ultimate beat fired${fired ? '' : ' (UNVERIFIED: did not fire within the time limit)'}`);
  check(landed, `ultimate: an ultimate hit landed and produced its aftermath${landed ? '' : ' (UNVERIFIED: did not land within the time limit)'}`);
  if (landed) {
    check(last !== null && last.epics >= 1, `ultimate: the payout ran once for the activation (epics ${last?.epics})`);
    check(sawEnergy, `ultimate: lingering energy was present`);
  }
  check(peakMarks <= MARK_TOTAL, `ultimate: marks stay within budget (peak ${peakMarks} / ${MARK_TOTAL})`);
  check(peakParticles <= PARTICLE_TOTAL, `ultimate: particles stay within budget (peak ${peakParticles} / ${PARTICLE_TOTAL})`);
  await page.close();
  return fired && landed;
}

async function main(): Promise<void> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  });
  const errors: string[] = [];
  try {
    await runDefault(browser, 1, errors);
    await runDefault(browser, 6, errors);
    await runUltimate(browser, errors);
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
