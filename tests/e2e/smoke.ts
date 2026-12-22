/**
 * Browser smoke test: opens the built or dev page, starts a match, plays a few seconds, and checks that the
 * game is running with no page errors. Needs a running server at SMOKE_URL (default http://localhost:4173)
 * and a Chromium binary at CHROME_PATH.
 */
import { chromium } from 'playwright-core';

const url = process.env.SMOKE_URL ?? 'http://localhost:4173/';
const exe = process.env.CHROME_PATH;
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const errors: string[] = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
  await page.waitForSelector('.picks button:not([disabled])', { timeout: 180_000 });
  await page.click('.picks button[data-id="tenka"]');
  await page.waitForTimeout(3000);
  await page.keyboard.press('KeyZ');
  await page.waitForTimeout(3000);
  const s = await page.evaluate(() => {
    const g = (window as unknown as { game: { state: { tick: number } } }).game;
    return g.state.tick;
  });
  if (s < 60) errors.push(`simulation did not advance (tick ${s})`);
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`smoke ok: simulation reached tick ${s}`);
} finally {
  await browser.close();
}
