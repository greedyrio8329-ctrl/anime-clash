import type { CharacterModel } from '../lib/model.ts';
import { facesCamera, headAngle, headPoint, px, stamp } from '../lib/model.ts';
import { type Part, type Raster, SHADE, ellipsoid, ribbon, sheet, tube } from '../lib/raster.ts';
import type { ChainDef, Face, Proportions, Skeleton } from '../lib/rig.ts';
import { type Frame, type V3, add, at, cross, dirAt, lerp3, mad, mul, norm, sub } from '../lib/vec.ts';

/** TENKA TAMAYA - firework artisan. Broad stance, brass mortar bracers, festival coat, shell on a rope belt. */

export const M = {
  skin: 1, hair: 2, coat: 3, trim: 4, pants: 5, wrap: 6, brass: 7, glow: 8, white: 9, iris: 10,
  ink: 11, mouth: 12, shoe: 13, band: 14, shell: 15, lining: 16, tip: 17, rope: 18,
  hot: 20, orange: 21, pink: 22, cyan: 23,
} as const;

const G = { torso: 1, head: 2, hair: 3, armR: 4, armL: 5, legR: 6, legL: 7, coat: 8, belt: 9, shell: 10, brR: 11, brL: 12, haR: 13, haL: 14, footR: 15, footL: 16, band: 17, tails: 18, fx: 19, chest: 20 } as const;

const body: Proportions = {
  ankle: 5, shin: 25, thigh: 25, hipHalf: 5.6, waist: 8, chest: 26, shoulderHalf: 12.2,
  upperArm: 16.5, foreArm: 16, neck: 5, headUp: 15.4, headScale: 1.12,
};
const HS = body.headScale;
const hs = (a: readonly number[]): number[] => a.map((v) => v * HS);

/** Hair locks in head space: base (fwd, up, right), direction, length, width. */
const LOCKS: readonly (readonly [V3, V3, number, number])[] = [
  [[1, 11, 1], [-0.7, 1, 0.1], 11, 7],
  [[4, 10, 2], [-0.3, 1, 0.2], 11, 6.5],
  [[-3, 10, 2], [-1, 0.75, 0.2], 13, 7],
  [[-6, 7, 3], [-1, 0.35, 0.3], 13, 7],
  [[-7, 3, 4], [-1, 0.0, 0.3], 11, 6.5],
  [[-7, -1, 3], [-1, -0.45, 0.2], 9, 6],
  [[-3, 9, -4], [-0.9, 0.9, -0.4], 11, 6],
  [[3, 10, -4], [-0.35, 1, -0.4], 10, 6],
  [[-6, 5, 6], [-0.8, 0.5, 0.6], 9, 5],
  [[-4, -1, 7], [-0.5, -0.9, 0.35], 7, 4.5],
];
/** Fringe over the headband. */
const BANGS: readonly (readonly [V3, V3, number, number])[] = [
  [[5.5, 11, 4.5], [0.75, -0.2, 0.5], 8.5, 5],
  [[7, 11, 0.5], [1, -0.1, 0.1], 9.5, 5.4],
  [[3, 10.5, 7], [0.2, -0.7, 0.6], 10.5, 5],
  [[6.4, 11, -4], [0.95, -0.15, -0.35], 7, 4.6],
];

const backOf = (h: Frame): V3 => at(h, -8.5, 4.5, 2);

const coatRing = 9;
const coatTail = (i: number): ChainDef => {
  // Open ring from the left front, round the back, to the right front.
  const th = (38 + (i / (coatRing - 1)) * 284) * (Math.PI / 180);
  const c = Math.cos(th);
  const s = Math.sin(th);
  return {
    id: `coat${i}`,
    anchor: (k) => ({ o: at({ ...k.hip, o: k.waist }, c * 7.8, -1, -s * 9.6), dir: dirAt(k.hip, c * 0.62, -1, -s * 0.66) }),
    segs: 4, len: 5.6, stiff: 0.3, gravity: 0.4, drag: 0.2, wind: 1, collide: true, pad: 3.6,
  };
};

const chains: ChainDef[] = [
  ...Array.from({ length: coatRing }, (_, i) => coatTail(i)),
  { id: 'tailA', anchor: (k) => ({ o: backOf(k.head), dir: dirAt(k.head, -1, -0.25, 0.3) }), segs: 7, len: 4, stiff: 0.09, gravity: 0.2, drag: 0.13, wind: 1.5 },
  { id: 'tailB', anchor: (k) => ({ o: backOf(k.head), dir: dirAt(k.head, -1, -0.8, 0.1) }), segs: 5, len: 4, stiff: 0.09, gravity: 0.26, drag: 0.13, wind: 1.3 },
  ...LOCKS.map((l, i): ChainDef => ({
    id: `hair${i}`,
    anchor: (k) => ({ o: at(k.head, l[0][0], l[0][1], l[0][2]), dir: dirAt(k.head, l[1][0], l[1][1], l[1][2]) }),
    segs: 3, len: l[2] / 3, stiff: 0.62, gravity: 0.1, drag: 0.25, wind: 0.7,
  })),
  { id: 'ropeA', anchor: (k) => ({ o: at({ ...k.hip, o: k.waist }, 7.5, -3, 2.5), dir: dirAt(k.hip, 0.3, -1, 0.1) }), segs: 4, len: 3.6, stiff: 0.08, gravity: 0.4, drag: 0.15, wind: 0.8, collide: true, pad: 1 },
];

const limb = (r: Raster, p: Part, a: V3, b: V3, radii: readonly number[], round = true): void => {
  const n = radii.length;
  tube(r, p, radii.map((_, i) => lerp3(a, b, i / (n - 1))), radii, radii, { seg: 10, round });
};

function drawArm(r: Raster, sh: V3, el: V3, ha: V3, chest: Frame, right: boolean): void {
  const g = right ? G.armR : G.armL;
  const fore = norm(sub(ha, el));
  limb(r, { group: g, mat: M.skin }, sh, el, [4.4, 4.5, 3.9, 3.3]);
  // Wide festival sleeve, gold hem.
  const dn = norm(sub(el, sh));
  const s0 = mad(sh, chest.r, right ? -2 : 2);
  tube(r, { group: g, mat: (_u, v) => (v > 0.84 ? M.trim : M.coat), noLine: false },
    [mad(s0, chest.u, 1.2), mad(sh, dn, 3), mad(sh, dn, 8), mad(sh, dn, 12.5)], [5.4, 6.4, 6.5, 7.2], [5.2, 6.2, 6.3, 7], { seg: 12 });
  limb(r, { group: g, mat: M.wrap }, el, ha, [3.3, 3.4, 2.7]);
  // Brass mortar bracer: three-ring barrel with a hot vent.
  const b = right ? G.brR : G.brL;
  const B = (t: number): V3 => mad(el, fore, t);
  tube(r, { group: b, mat: M.brass }, [B(2.5), B(3), B(5), B(5.4), B(11.2), B(11.6), B(13.8), B(14.3)], [4.8, 6.2, 6.2, 5.2, 5.2, 6.4, 6.6, 5.4], undefined, { seg: 12 });
  tube(r, { group: b, mat: M.glow, shade: 3, noLine: true }, [B(7.2), B(9.2)], [5.5, 5.5], undefined, { seg: 12 });
  // Fist, knuckles forward.
  const h = right ? G.haR : G.haL;
  const fist = mad(ha, fore, 2.4);
  const up = norm(cross(cross(fore, [0, 1, 0]), fore));
  const rt = norm(cross(fore, up));
  const curl = (_u: number, v: number): number => (Math.abs(v - 0.36) < 0.05 || Math.abs(v - 0.56) < 0.05 ? -2 : 0);
  tube(r, { group: h, mat: M.skin, shade: curl }, [mad(fist, up, -3.6), mad(fist, up, -2.4), mad(fist, up, 0), mad(fist, up, 2.4), mad(fist, up, 3.7)], [2.8, 3.9, 4.3, 4.1, 3], [2.6, 3.5, 3.7, 3.6, 2.7], { seg: 10, axis: fore, round: true });
  ellipsoid(r, { group: h, mat: M.skin, bias: 1 }, add(mad(fist, fore, 1.6), add(mul(rt, right ? 2.6 : -2.6), mul(up, 0.6))), mul(fore, 2.5), mul(up, 1.4), mul(rt, 1.5), 8, 5);
  ellipsoid(r, { group: h, mat: M.wrap, noLine: true }, mad(ha, fore, 0.3), mul(fore, 2.2), mul(up, 3.7), mul(rt, 3.6), 10, 6);
}

function drawLeg(r: Raster, hi: V3, kn: V3, an: V3, foot: Frame, right: boolean): void {
  const g = right ? G.legR : G.legL;
  // Baggy work trousers that gather above the shin wraps.
  const T = (a: V3, b: V3, t: number): V3 => lerp3(a, b, t);
  const fold = (u: number, v: number): number => {
    const k = Math.abs(((u * 3 + v * 2.2) % 1) - 0.5);
    return v > 0.5 && v < 0.62 ? (k < 0.16 ? -1 : 0) : v > 0.74 ? (k < 0.14 ? -2 : k > 0.42 ? 1 : 0) : v < 0.3 && k < 0.07 ? -1 : 0;
  };
  tube(r, { group: g, mat: M.pants, shade: fold },
    [mad(hi, [0, 1, 0], 2), T(hi, kn, 0.35), T(hi, kn, 0.75), kn, T(kn, an, 0.22), T(kn, an, 0.45), T(kn, an, 0.56)],
    [6.6, 7.4, 7.2, 6.6, 7.2, 7, 4.4], undefined, { seg: 12, round: true });
  limb(r, { group: g, mat: (_u, v) => (Math.floor(v * 7) % 2 ? M.wrap : M.band), noLine: true }, T(kn, an, 0.52), an, [4, 3.6, 3.1]);
  // Split-toe boot.
  const f = right ? G.footR : G.footL;
  const F = (x: number, y: number, z = 0): V3 => at(foot, x, y, z);
  tube(r, { group: f, mat: M.shoe }, [F(0, 1.5), F(-0.5, -1.5)], [3.3, 3.5], undefined, { seg: 10, round: true });
  tube(r, { group: f, mat: M.shoe }, [F(-3.4, -2.6), F(0, -2.1), F(5, -2.5), F(9, -3.2), F(10.8, -3.6)], [1.9, 2.6, 2.6, 1.9, 1.1], [2.6, 3.2, 3.6, 3.2, 1.8], { seg: 10, axis: foot.u, round: true });
  tube(r, { group: f, mat: M.band, noLine: true }, [F(-3.6, -4.4), F(4, -4.4), F(10.4, -4.5)], [0.7, 0.7, 0.6], [2.8, 3.7, 2.2], { seg: 8, axis: foot.u });
}

function drawTorso(r: Raster, s: Skeleton): void {
  const c = s.chest;
  const h = s.hip;
  const W: Frame = { ...h, o: s.waist };
  const pts: V3[] = [at(h, 0, -4), at(h, 0, 1), at(W, 0, 0), at(c, 0.2, -6), at(c, 0.8, 2), at(c, 0.6, 8), at(c, 0.2, 12.2), at(c, 0.4, 14.6)];
  const dep = [5.4, 6.4, 5.8, 6.8, 8, 7.6, 5, 3.4];
  const wid = [7, 8, 7.4, 8.8, 10.4, 10.8, 8.6, 4];
  // u = 0 faces forward; wrapped chest shows through the open coat.
  const f = (u: number): number => Math.min(u, 1 - u);
  tube(r, { group: G.chest, mat: (_u, v) => (v < 0.24 ? M.pants : v < 0.86 ? (Math.floor(v * 17) % 2 ? M.wrap : M.band) : M.skin) }, pts, dep, wid, { seg: 16, axis: c.f });
  const cpts = pts.slice(2);
  tube(r, { group: G.coat, mat: (u, v) => (f(u) < 0.085 - v * 0.045 ? 0 : f(u) < 0.135 - v * 0.03 ? M.trim : M.coat) },
    cpts, dep.slice(2).map((d) => d + 1.3), wid.slice(2).map((d) => d + 1.3), { seg: 28, axis: c.f, capStart: false, capEnd: false });
  tube(r, { group: G.torso, mat: M.skin }, [at(c, 0.4, 12), at(s.head, -1.5, -7)], [3.7, 3.4], undefined, { seg: 10 });
}

function drawHead(r: Raster, s: Skeleton, ch: ReadonlyMap<string, readonly V3[]>): void {
  const h = s.head;
  const ys = [-10.6, -8.6, -5.4, -1.4, 3, 7, 10.2, 11.8];
  const cx = [4.4, 3.2, 1.7, 0.7, 0.2, -0.2, -0.4, -0.6];
  const dep = [1.7, 4.4, 7, 8.4, 9, 8.8, 6.4, 2.4];
  const wid = [1.6, 3.8, 6.4, 7.6, 8.1, 7.9, 5.8, 2.2];
  tube(r, { group: G.head, mat: M.skin }, ys.map((y, i) => at(h, cx[i]!, y)), hs(dep), hs(wid), { seg: 18, axis: h.f });
  // Ear.
  ellipsoid(r, { group: G.head, mat: M.skin }, at(h, -0.6, -1.2, 7.8), mul(h.f, 1.8), mul(h.u, 2.5), mul(h.r, 1.1), 8, 6);
  // Skull cap of hair, open at the face.
  const front = (u: number): number => Math.min(u, 1 - u);
  tube(r, { group: G.hair, mat: (u, v) => (front(u) < 0.2 && v < 0.5 ? 0 : front(u) < 0.27 && v < 0.26 ? 0 : M.hair) },
    [-4.6, -1, 3, 7, 10.6, 12.6].map((y) => at(h, -0.9, y)), hs([7.6, 9.2, 9.9, 9.8, 7.2, 2.8]), hs([6.6, 8.3, 9.1, 8.9, 6.6, 2.4]), { seg: 24, axis: h.f });
  // Headband with a rolled knot at the back.
  tube(r, { group: G.band, mat: M.band }, [4, 4.6, 6.9, 7.5].map((y) => at(h, -0.2 + (y - 5) * 0.12, y)), hs([9.7, 10.3, 10.2, 9.6]), hs([8.8, 9.4, 9.3, 8.7]), { seg: 22, axis: h.f, capStart: false, capEnd: false });
  ellipsoid(r, { group: G.band, mat: M.band }, backOf(h), mul(h.f, 2.3), mul(h.u, 2.7), mul(h.r, 2.2), 8, 6);
  const lock = (pts: readonly V3[], w: number, bias: number): void => {
    const n = pts.length;
    const rad = pts.map((_, i) => (w / 2) * Math.pow(1 - i / (n - 1), 0.75) + 0.1);
    tube(r, { group: G.hair, mat: (_u, v) => (v > 0.66 ? M.tip : M.hair), bias }, pts, rad, rad.map((x) => x * 0.72), { seg: 8 });
  };
  LOCKS.forEach((l, i) => lock(ch.get(`hair${i}`)!, l[3], 0));
  for (const [b, d, L, w] of BANGS) {
    const p0 = at(h, b[0], b[1], b[2]);
    const dir = dirAt(h, d[0], d[1], d[2]);
    const dn = dirAt(h, 0.05, -1, 0);
    lock([p0, mad(p0, dir, L * 0.4), mad(mad(p0, dir, L * 0.62), dn, L * 0.18), mad(mad(p0, dir, L * 0.72), dn, L * 0.5)], w, 2.2);
  }
}

/**
 * Hand-placed face pixels at output resolution. near/far = eye closer to / further from the camera.
 * L lash, W white, I iris, P pupil, H brow, T teeth, M mouth interior, R tongue, s skin shade.
 */
const EYE_OPEN = { near: ['.LLLL.', 'LLLLLL', 'LWPIW.', '.WPIW.', '.WIIW.', '..ss..'], far: ['LLLL.', 'LLLLL', 'WPIL.', 'WPI..', 'WII..', '.s...'] };
const EYE_NARROW = { near: ['LLL...', 'LLLLLL', '.WPIWL', '.WPIW.', '..ss..'], far: ['..LLL', 'LLLL.', 'WPIL.', 'WPI..', '.s...'] };
const STAMPS: Record<Face, { near: string[]; far: string[]; browN: string[]; browF: string[]; mouth: string[] }> = {
  fight: { ...EYE_NARROW, browN: ['HHH...', '..HHHH'], browF: ['..HH', 'HHH.'], mouth: ['.LLLL', '..ss.'] },
  calm: { ...EYE_OPEN, browN: ['.HHHH.', 'H.....'], browF: ['HHH.'], mouth: ['.LLL.', '..s..'] },
  smile: { ...EYE_OPEN, browN: ['.HHHH.', 'H....H'], browF: ['HHH.', '...H'], mouth: ['L....L', 'LTTTTL', '.LRRL.', '..LL..'] },
  shout: { ...EYE_NARROW, browN: ['HHH...', '..HHHH'], browF: ['..HH', 'HHH.'], mouth: ['.LLLL.', 'LTTTTL', 'LMMMML', 'LMRRML', '.LLLL.'] },
  grit: { ...EYE_NARROW, browN: ['HHH...', '..HHHH'], browF: ['..HH', 'HHH.'], mouth: ['LLLLLL', 'LTTLTL', 'LTTLTL', '.LLLL.'] },
  hurt: { near: ['LL....', '..LLL.', 'LL....'], far: ['..LL', 'LL..', '..LL'], browN: ['....HH', '.HHH..'], browF: ['HH..', '..HH'], mouth: ['.LLLL', 'LTTTL', 'LMMML', '.LLL.'] },
  closed: { near: ['L....L', '.LLLL.'], far: ['L..L', '.LL.'], browN: ['.HHHH.'], browF: ['HHH.'], mouth: ['.LLL.'] },
};

const KEY = {
  L: px(M.ink, SHADE.LINE), W: px(M.white, SHADE.SPEC), I: px(M.iris, SHADE.LIGHT), P: px(M.iris, SHADE.DEEP), H: px(M.hair, SHADE.LINE),
  T: px(M.white, SHADE.SPEC), M: px(M.mouth, SHADE.DEEP), R: px(M.mouth, SHADE.LIGHT), s: px(M.skin, SHADE.DARK),
};

export const tenka: CharacterModel = {
  id: 'tenka',
  body,
  chains,
  materials: (() => {
    const m = [] as CharacterModel['materials'] extends readonly (infer T)[] ? T[] : never;
    m[M.skin] = { ramp: ['#6b2f33', '#a45642', '#d98a5c', '#f7b884', '#ffdfb4'], line: '#3a1522' };
    m[M.hair] = { ramp: ['#0b2433', '#0f4250', '#17706f', '#2fa695', '#8cebcb'], line: '#07131f' };
    m[M.tip] = { ramp: ['#135a5e', '#1f8a7f', '#46c9a8', '#93f2cd', '#e2fff0'], line: '#07131f' };
    m[M.coat] = { ramp: ['#4b0d38', '#811748', '#c4275c', '#f0527a', '#ff9db0'], line: '#26061f' };
    m[M.lining] = { ramp: ['#2c0a2b', '#4b0d38', '#6b1343', '#811748', '#a32053'], line: '#1a0518' };
    m[M.trim] = { ramp: ['#7a3d14', '#b9701c', '#eda92f', '#ffd65e', '#fff5bd'], line: '#3d1a0e' };
    m[M.pants] = { ramp: ['#141338', '#1f2359', '#303c8c', '#4c61bf', '#86a0ec'], line: '#0a0920' };
    m[M.wrap] = { ramp: ['#6d5567', '#a58d93', '#dccabc', '#f7eedd', '#ffffff'], line: '#33253a' };
    m[M.band] = { ramp: ['#6d5b74', '#a99cab', '#e3dcdc', '#fbf7f2', '#ffffff'], line: '#33253a' };
    m[M.rope] = { ramp: ['#6b4326', '#a5753b', '#d9ad62', '#f5d793', '#fff3cb'], line: '#331c14' };
    m[M.brass] = { ramp: ['#4a2119', '#8d4f20', '#d4923a', '#f9cc66', '#fff6c8'], line: '#260e10' };
    m[M.glow] = { ramp: ['#ff6a1f', '#ff8a2a', '#ffb23d', '#ffd968', '#fff6c4'], line: '#8a2c10', glow: 0.75 };
    m[M.white] = { ramp: ['#a9a3bd', '#d8d4e4', '#f7f5fb', '#ffffff', '#ffffff'] };
    m[M.iris] = { ramp: ['#7a2f08', '#a34d0c', '#d97a14', '#ffae22', '#ffc94a'] };
    m[M.ink] = { ramp: ['#1b0e1e', '#1b0e1e', '#1b0e1e', '#2a1730', '#2a1730'], line: '#1b0e1e' };
    m[M.mouth] = { ramp: ['#4d1020', '#7d1c2c', '#b53a3f', '#e0686a', '#ff9d94'], line: '#33101c' };
    m[M.shoe] = { ramp: ['#15122a', '#221d42', '#353060', '#514b8a', '#7f7bbd'], line: '#0a0816' };
    m[M.shell] = { ramp: ['#5b2a1e', '#90502c', '#c98749', '#ecb978', '#ffe4b4'], line: '#2c1210' };
    m[M.hot] = { ramp: ['#ffe07a', '#fff0a8', '#fffbe0', '#ffffff', '#ffffff'], line: '#ffc24a', glow: 1 };
    m[M.orange] = { ramp: ['#ff7a1f', '#ff962e', '#ffb648', '#ffd070', '#ffe7a8'], line: '#e8541a', glow: 0.85 };
    m[M.pink] = { ramp: ['#ff2f7d', '#ff4f93', '#ff7cb0', '#ffa6ca', '#ffd2e3'], line: '#c4175e', glow: 0.8 };
    m[M.cyan] = { ramp: ['#1fb8d6', '#3ad6ea', '#6ff0fa', '#aef9ff', '#e2feff'], line: '#0f86ad', glow: 0.8 };
    return m;
  })(),
  altMaterials: (() => {
    const m = [] as CharacterModel['materials'] extends readonly (infer T)[] ? T[] : never;
    m[M.hair] = { ramp: ['#2a1424', '#552238', '#94384a', '#d3625c', '#ffb48c'], line: '#170a18' };
    m[M.tip] = { ramp: ['#94384a', '#d3625c', '#ff9c74', '#ffcf9c', '#fff0d0'], line: '#170a18' };
    m[M.coat] = { ramp: ['#0c2a4a', '#13497a', '#1f7ab5', '#45abe0', '#9adcff'], line: '#07162b' };
    m[M.lining] = { ramp: ['#081c33', '#0c2a4a', '#103a62', '#13497a', '#185c94'], line: '#050f1e' };
    m[M.pants] = { ramp: ['#2a2230', '#443848', '#6d5d6b', '#9c8b94', '#d0c3c4'], line: '#17121b' };
    return m;
  })(),

  draw(r, s, ch) {
    drawArm(r, s.shL, s.elL, s.haL, s.chest, false);
    drawLeg(r, s.hiL, s.knL, s.anL, s.footL, false);
    drawLeg(r, s.hiR, s.knR, s.anR, s.footR, true);
    drawTorso(r, s);

    // Coat skirt.
    const cols = Array.from({ length: coatRing }, (_, i) => ch.get(`coat${i}`)!);
    sheet(r, { group: G.tails, mat: (u, v) => (v > 0.86 || u < 0.05 || u > 0.95 ? M.trim : M.coat) }, cols);

    // Rope belt, firework shell on the back hip.
    const W: Frame = { ...s.hip, o: s.waist };
    const ring: V3[] = Array.from({ length: 19 }, (_, i) => {
      const t = (i / 18) * Math.PI * 2;
      return at(W, Math.cos(t) * 8, -2.2 + Math.sin(t * 2) * 0.3, Math.sin(t) * 9.6);
    });
    tube(r, { group: G.belt, mat: (u, v) => ((u * 2 + v * 26) % 1 < 0.42 ? M.trim : M.rope) }, ring, ring.map(() => 2.1), undefined, { seg: 8 });
    ellipsoid(r, { group: G.belt, mat: M.rope }, at(W, 8.6, -2.4, 2.4), mul(s.hip.f, 2.4), mul(s.hip.u, 2.8), mul(s.hip.r, 2.8), 8, 6);
    const ra = ch.get('ropeA')!;
    tube(r, { group: G.belt, mat: (_u, v) => (v > 0.7 ? M.wrap : M.rope) }, ra, ra.map((_, i) => 1.4 + (i / (ra.length - 1)) * 1.1), undefined, { seg: 7 });
    const sc = at(W, -7.6, -6.4, 7.2);
    ellipsoid(r, { group: G.shell, mat: (u, v) => (Math.abs(v - 0.5) < 0.1 ? M.trim : (u * 6) % 1 < 0.14 ? M.brass : M.shell) }, sc, mul(s.hip.f, 6), mul(s.hip.u, 6), mul(s.hip.r, 6), 18, 12);
    ribbon(r, { group: G.shell, mat: M.wrap }, [at(W, -8, -1, 7.4), at(W, -8.4, 1.6, 8), at(W, -10, 3.4, 8.4)], [1.6, 1.4, 1.2]);

    drawHead(r, s, ch);
    for (const [id, w] of [['tailA', 4.2], ['tailB', 3.6]] as const) {
      const p = ch.get(id)!;
      ribbon(r, { group: G.band, mat: M.band }, p, p.map((_, i) => w * (0.7 + 0.5 * (i / (p.length - 1)))));
    }
    drawArm(r, s.shR, s.elR, s.haR, s.chest, true);
  },

  face(f, r, s, face) {
    const h = s.head;
    const a = headAngle(h);
    const st = STAMPS[face];
    const put = (x: number, y: number, z: number, rows: string[]): void => {
      if (facesCamera(h, x, 0, z)) stamp(f, r, headPoint(h, x, y, z), rows, KEY, a, G.head);
    };
    put(7.4, -1.6, 4.0, st.near);
    put(8.0, -1.6, -2.9, st.far);
    put(7.4, 2.0, 4.1, st.browN);
    put(8.2, 2.0, -2.8, st.browF);
    put(7.6, -7.0, 1.2, st.mouth);
    put(9.0, -4.0, 0.6, ['.s', 's.']);
  },

  sockets(s) {
    const fR = norm(sub(s.haR, s.elR));
    const fL = norm(sub(s.haL, s.elL));
    return {
      handR: mad(s.haR, fR, 3), handL: mad(s.haL, fL, 3),
      footR: at(s.footR, 7, -2), footL: at(s.footL, 7, -2),
      head: s.head.o, chest: s.chest.o, hip: s.hip.o,
      muzzleR: mad(s.haR, fR, -2), muzzleL: mad(s.haL, fL, -2),
      shell: add(s.waist, mul(s.hip.f, -7)),
    };
  },
};
