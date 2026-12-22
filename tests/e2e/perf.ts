/**
 * Performance measurement for 1v1 (2 fighters), 3v3 (6 fighters) and 6v6 (12 fighters).
 *
 * For each configuration it records, over a sampling window after a warm-up:
 *   - frame intervals from requestAnimationFrame (average FPS, p50 / p95 / p99 / max frame time, std dev)
 *   - CPU time in the fight scene's update per frame (simulation ticks + drawing + HUD), moving average and max
 *   - simulation time per tick (moving average and max)
 *   - sprites drawn, effects alive (peak and average), fighters alive
 *
 * GPU time is NOT measured here. This runs in whatever browser is given. In the sandbox that is headless
 * Chromium with software WebGL (SwiftShader), so its frame rates say nothing about a real GPU. Results are
 * written to tests/e2e/output/perf.json with the environment recorded in the file.
 *
 *   SMOKE_URL   default http://localhost:4173/
 *   CHROME_PATH optional Chromium executable
 *   PERF_SECONDS sampling window per configuration, default 12
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';

const url = process.env.SMOKE_URL ?? 'http://localhost:4173/';
const seconds = Number(process.env.PERF_SECONDS ?? 12);
const out = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(out, { recursive: true });

const CONFIGS = [
  { size: 1, fighters: 2 },
  { size: 3, fighters: 6 },
  { size: 6, fighters: 12 },
];

/** In-page sampling, as plain source strings so the TypeScript loader adds no helpers the browser lacks. */
const START_SAMPLING = `(() => {
  const w = window;
  w.__dt = []; w.__samples = []; w.__stop = false;
  let last = performance.now();
  const frame = (t) => { w.__dt.push(t - last); last = t; if (!w.__stop) requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  const sampler = setInterval(() => {
    const g = w.game;
    if (w.__stop || !g) return;
    w.__samples.push({ tick: g.state.tick, fighters: g.stats.fighters, sprites: g.stats.sprites, effects: g.stats.effects,
      updateMs: g.stats.updateMs, updateMsMax: g.stats.updateMsMax, tickMs: g.stats.tickMs, tickMsMax: g.stats.tickMsMax, fps: g.stats.fps });
  }, 100);
  w.__sampler = sampler;
})()`;

const STOP_SAMPLING = `(() => {
  const w = window;
  w.__stop = true;
  clearInterval(w.__sampler);
  return { dt: w.__dt, samples: w.__samples };
})()`;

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

const pct = (sorted: number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;

async function main(): Promise<void> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const env = await browser.version();
  const results: Record<string, unknown>[] = [];
  try {
    for (const cfg of CONFIGS) {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
      await start(page, cfg.size);
      await page.waitForTimeout(3000); // warm-up: textures, first draws, round intro
      // Sample frame intervals in the page, and game stats every 100 ms.
      await page.evaluate(START_SAMPLING);
      await page.waitForTimeout(seconds * 1000);
      const data = (await page.evaluate(STOP_SAMPLING)) as { dt: number[]; samples: any[] };
      await page.close();

      // Drop the first interval (the sampler starts mid-frame) and any zero-length entries.
      const dt = data.dt.slice(1).filter((x) => x > 0).sort((a, b) => a - b);
      const mean = dt.reduce((s, x) => s + x, 0) / dt.length;
      const sd = Math.sqrt(dt.reduce((s, x) => s + (x - mean) ** 2, 0) / dt.length);
      const sm = data.samples;
      const avg = (k: string) => sm.reduce((s, x) => s + (x[k] as number), 0) / Math.max(1, sm.length);
      const peak = (k: string) => Math.max(0, ...sm.map((x) => x[k] as number));
      const ticks = sm.length ? sm[sm.length - 1].tick - sm[0].tick : 0;
      const row = {
        fighters: cfg.fighters,
        teamSize: cfg.size,
        seconds,
        frames: dt.length,
        avgFps: +(1000 / mean).toFixed(1),
        frameMs: {
          mean: +mean.toFixed(2),
          stdDev: +sd.toFixed(2),
          p50: +pct(dt, 50).toFixed(2),
          p95: +pct(dt, 95).toFixed(2),
          p99: +pct(dt, 99).toFixed(2),
          max: +(dt[dt.length - 1] ?? 0).toFixed(2),
        },
        updateMsAvg: +avg('updateMs').toFixed(3),
        updateMsPeak: +peak('updateMsMax').toFixed(3),
        simTickMsAvg: +avg('tickMs').toFixed(3),
        simTickMsPeak: +peak('tickMsMax').toFixed(3),
        simTicksPerSecond: +(ticks / seconds).toFixed(1),
        spritesAvg: +avg('sprites').toFixed(1),
        spritesPeak: peak('sprites'),
        effectsAvg: +avg('effects').toFixed(1),
        effectsPeak: peak('effects'),
        fightersAlivePeak: peak('fighters'),
      };
      results.push(row);
      console.log(JSON.stringify(row));
    }
  } finally {
    await browser.close();
  }
  const file = { measuredAt: new Date().toISOString(), environment: { browser: env, renderer: 'headless Chromium, SwiftShader software WebGL (no GPU in sandbox)', url }, results };
  writeFileSync(join(out, 'perf.json'), JSON.stringify(file, null, 2));
  console.log('wrote tests/e2e/output/perf.json');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
