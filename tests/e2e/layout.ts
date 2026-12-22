/**
 * Battlefield layout check for 1 v 1 and 6 v 6 at several browser sizes. Starts each match from the select
 * screen, then checks the HUD and combat area in the live page:
 *
 *   - HUD panels, clock and team labels stay on screen and do not overlap each other.
 *   - No label is clipped (text wider than its box).
 *   - Every fighter's health row belongs to the right fighter (name and bar width match the sim).
 *   - Every fighter is inside the game canvas, at the start and after a few seconds.
 *   - The HUD top panels do not cover any fighter.
 *   - The keys panel is hidden by default, and when opened (H) it does not cover any fighter.
 *   - No uncaught JavaScript errors.
 *
 * Also saves a screenshot per configuration to tests/e2e/output/.
 *
 *   SMOKE_URL   default http://localhost:4173/
 *   CHROME_PATH optional Chromium executable
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';

const url = process.env.SMOKE_URL ?? 'http://localhost:4173/';
const out = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(out, { recursive: true });

const VIEWPORTS: [number, number][] = [
  [1920, 1080],
  [1600, 900],
  [1280, 720],
  [1024, 768],
];
const MODES: { size: number; label: string }[] = [
  { size: 1, label: '1v1' },
  { size: 6, label: '6v6' },
];

const failures: string[] = [];
let passed = 0;
const check = (ok: boolean, msg: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (ok) passed++;
  else failures.push(msg);
};

interface Box { left: number; right: number; top: number; bottom: number }
const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const inside = (a: Box, b: Box): boolean => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;

async function startMatch(page: Page, size: number): Promise<void> {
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
  await page.waitForTimeout(800);
}

/**
 * Everything the checks need, read from the live page in one call. Kept as a plain source string so the
 * TypeScript loader does not add helpers that do not exist in the browser.
 */
const READ_LAYOUT = `(() => {
  const q = (s) => document.querySelector(s);
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  };
  const game = window.game;
  const canvas = document.querySelector('#game canvas');
  const f = game.state.f.map((x) => ({ side: x.side, name: x.def.name, hp: x.hp, max: x.def.stats.hp, state: x.state, index: x.index }));
  const boxes = f.map((x) => game.screenBox(x.index));
  const rows = [...document.querySelectorAll('.side')].map((side) => ({
    side: Number(side.dataset.side),
    rows: [...side.querySelectorAll('.mem')].map((row) => ({
      name: (row.querySelector('.mname') || {}).textContent || '',
      width: (row.querySelector('.mhp') || {}).style ? row.querySelector('.mhp').style.width : '',
      nameScroll: row.querySelector('.mname') ? row.querySelector('.mname').scrollWidth : 0,
      nameClient: row.querySelector('.mname') ? row.querySelector('.mname').clientWidth : 0,
      box: rect(row),
    })),
    panel: rect(side),
  }));
  const labels = [...document.querySelectorAll('.name, .clock, .mname, .mech')].map((el) => ({
    text: el.textContent || '',
    clipped: el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible',
    box: rect(el),
  }));
  const help = q('#help');
  const hint = q('#help-hint');
  return {
    canvas: rect(canvas),
    f: f,
    boxes: boxes,
    rows: rows,
    labels: labels,
    panels: [...document.querySelectorAll('.hud-top .side, .hud-top .clock')].map((el) => rect(el)),
    helpVisible: help ? getComputedStyle(help).display !== 'none' : false,
    helpBox: rect(help),
    hintBox: rect(hint),
    viewport: { w: window.innerWidth, h: window.innerHeight },
    tick: game.state.tick,
  };
})()`;

interface FighterInfo { side: number; name: string; hp: number; max: number; state: string; index: number }
interface RowInfo { name: string; width: string; nameScroll: number; nameClient: number; box: Box | null }
interface Layout {
  canvas: Box | null;
  f: FighterInfo[];
  boxes: (Box | null)[];
  rows: { side: number; rows: RowInfo[]; panel: Box | null }[];
  labels: { text: string; clipped: boolean; box: Box | null }[];
  panels: Box[];
  helpVisible: boolean;
  helpBox: Box | null;
  hintBox: Box | null;
  viewport: { w: number; h: number };
  tick: number;
}

async function readLayout(page: Page): Promise<Layout> {
  return (await page.evaluate(READ_LAYOUT)) as Layout;
}

async function checkLayout(page: Page, tag: string, size: number): Promise<void> {
  const L = await readLayout(page);
  const canvas = L.canvas!;

  // HUD on screen and not overlapping itself.
  const panels = L.panels;
  check(panels.every((p) => inside(p, { left: 0, top: 0, right: L.viewport.w, bottom: L.viewport.h })), `${tag}: HUD panels inside the viewport`);
  let hudOverlap = false;
  for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) if (overlaps(panels[i]!, panels[j]!)) hudOverlap = true;
  check(!hudOverlap, `${tag}: HUD panels and clock do not overlap each other`);

  // Labels: not clipped.
  const clipped = L.labels.filter((l) => l.clipped).map((l) => l.text);
  check(clipped.length === 0, `${tag}: no clipped labels${clipped.length ? ` (${clipped.join(', ')})` : ''}`);
  const offscreen = L.labels.filter((l) => l.box && (l.box.left < 0 || l.box.right > L.viewport.w + 1)).map((l) => l.text);
  check(offscreen.length === 0, `${tag}: no labels off the screen edge${offscreen.length ? ` (${offscreen.join(', ')})` : ''}`);

  // Team labels and member rows.
  const sides = L.rows;
  for (const side of sides) {
    const expected = L.f.filter((x) => x.side === side.side);
    check(side.rows.length === (size === 1 ? 0 : size), `${tag}: side ${side.side} lists ${size === 1 ? 'no rows (1v1 layout)' : size + ' fighter rows'} (got ${side.rows.length})`);
    if (size > 1) {
      side.rows.forEach((row, k) => {
        const f = expected[k]!;
        check(row.name === f.name, `${tag}: side ${side.side} row ${k} names ${f.name} (shows "${row.name}")`);
        const want = (Math.max(0, f.hp) / f.max) * 100;
        const got = parseFloat(row.width);
        check(Math.abs(got - want) < 2, `${tag}: side ${side.side} row ${k} health bar ${got.toFixed(1)}% matches ${f.name} ${want.toFixed(1)}%`);
        check(row.nameScroll <= row.nameClient + 1, `${tag}: side ${side.side} row ${k} name not clipped`);
      });
    }
  }

  // Every fighter visible in the canvas.
  const notVisible = L.f.filter((_, i) => !L.boxes[i] || !inside(L.boxes[i]!, canvas)).map((x) => `${x.name}#${x.index}`);
  check(notVisible.length === 0, `${tag}: all ${L.f.length} fighters inside the game view${notVisible.length ? ` (outside: ${notVisible.join(', ')})` : ''}`);

  // HUD panels do not cover living fighters.
  const living = L.f.map((x, i) => ({ x, b: L.boxes[i]! })).filter((o) => o.x.state !== 'ko' && o.b);
  const underHud = living.filter((o) => panels.some((p) => overlaps(p, o.b))).map((o) => `${o.x.name}#${o.x.index}`);
  check(underHud.length === 0, `${tag}: HUD does not cover any living fighter${underHud.length ? ` (covered: ${underHud.join(', ')})` : ''}`);

  // Keys panel: hidden by default; when open it must not cover a fighter.
  check(!L.helpVisible, `${tag}: keys panel hidden by default`);
  await page.keyboard.press('KeyH');
  await page.waitForTimeout(150);
  const open = await readLayout(page);
  check(open.helpVisible, `${tag}: H opens the keys panel`);
  if (open.helpBox) {
    const cover = open.f.filter((_, i) => open.boxes[i] && overlaps(open.helpBox!, open.boxes[i]!)).map((x) => `${x.name}#${x.index}`);
    check(cover.length === 0, `${tag}: open keys panel does not cover fighters${cover.length ? ` (covered: ${cover.join(', ')})` : ''}`);
  }
  await page.keyboard.press('KeyH');
  await page.waitForTimeout(100);
  const hint = (await readLayout(page)).hintBox;
  check(!!hint && hint.right <= L.viewport.w + 1 && hint.bottom <= L.viewport.h + 1, `${tag}: keys hint button on screen`);
}

async function main(): Promise<void> {
  const browser: Browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  });
  const errors: string[] = [];
  try {
    for (const [w, h] of VIEWPORTS) {
      for (const mode of MODES) {
        const page = await browser.newPage({ viewport: { width: w, height: h } });
        page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(`console: ${m.text()}`);
        });
        const tag = `${mode.label} @${w}x${h}`;
        await startMatch(page, mode.size);
        await checkLayout(page, `${tag} start`, mode.size);
        await page.waitForTimeout(4000);
        await checkLayout(page, `${tag} +4s`, mode.size);
        await page.screenshot({ path: join(out, `layout-${mode.label}-${w}x${h}.png`) });
        await page.close();
      }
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
