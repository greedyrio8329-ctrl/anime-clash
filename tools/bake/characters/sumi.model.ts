import type { CharacterModel } from '../lib/model.ts';
import { facesCamera, headAngle, headPoint, px, stamp } from '../lib/model.ts';
import { type Part, type Raster, SHADE, ellipsoid, ribbon, sheet, tube } from '../lib/raster.ts';
import type { ChainDef, Face, Pose, Proportions, Skeleton } from '../lib/rig.ts';
import { type Frame, type V3, add, at, cross, dirAt, lerp3, mad, mul, norm, sub } from '../lib/vec.ts';

/** SUMI HAYASAKA - the Calligrapher. Fights with a spear-length ink brush; long lines, wide sleeves, long hair. */

export const M = {
  skin: 1, hair: 2, haori: 3, wash: 4, hakama: 5, obi: 6, gold: 7, seal: 8, white: 9, iris: 10,
  ink: 11, mouth: 12, sandal: 13, tabi: 14, shaft: 15, bristle: 16, streak: 17, under: 18,
  glow: 20, inkFx: 21, paper: 22, sealFx: 23,
} as const;

const G = { torso: 1, head: 2, hair: 3, armR: 4, armL: 5, legR: 6, legL: 7, coat: 8, obi: 9, bow: 10, slR: 11, slL: 12, haR: 13, haL: 14, footR: 15, footL: 16, wpn: 17, tails: 18, side: 20, tassel: 21 } as const;

const body: Proportions = {
  ankle: 4.6, shin: 25, thigh: 25, hipHalf: 4.8, waist: 8.5, chest: 23, shoulderHalf: 9.4,
  upperArm: 15, foreArm: 15, neck: 5, headUp: 15, headScale: 1.1,
};
const HS = body.headScale;
const hs = (a: readonly number[]): number[] => a.map((v) => v * HS);

/** Brush measurements along the shaft, from the right hand. */
export const BRUSH = { butt: -36, ferrule: 42, root: 47, tip: 66 } as const;

const BACK = 7;
const backHair = (i: number): ChainDef => {
  const a = ((i / (BACK - 1)) * 2 - 1) * 1.15;
  return {
    id: `back${i}`,
    anchor: (k) => ({ o: at(k.head, -4.5 - Math.cos(a) * 4, 1 + Math.cos(a) * 2, Math.sin(a) * 7.2), dir: dirAt(k.head, -0.45 * Math.cos(a), -1, Math.sin(a) * 0.18) }),
    segs: 8, len: 6.3 - Math.abs(i - 3) * 0.25, stiff: 0.1, gravity: 0.3, drag: 0.14, wind: 1.05, collide: true, pad: 1.8,
  };
};
const COAT = 9;
const coatTail = (i: number): ChainDef => {
  const th = (42 + (i / (COAT - 1)) * 276) * (Math.PI / 180);
  const c = Math.cos(th);
  const s = Math.sin(th);
  return {
    id: `coat${i}`,
    anchor: (k) => ({ o: at({ ...k.hip, o: k.waist }, c * 6.8, -0.5, -s * 8.2), dir: dirAt(k.hip, c * 0.55, -1, -s * 0.6) }),
    segs: 5, len: 6, stiff: 0.2, gravity: 0.34, drag: 0.18, wind: 1.15, collide: true, pad: 3.6,
  };
};
const sleeve = (side: 'R' | 'L', i: number): ChainDef => ({
  id: `sl${side}${i}`,
  anchor: (k) => {
    const el = side === 'R' ? k.elR : k.elL;
    const ha = side === 'R' ? k.haR : k.haL;
    return { o: lerp3(el, ha, [-0.12, 0.42, 0.9][i]!), dir: [0, -1, 0] };
  },
  segs: 4, len: [4.4, 5.4, 5.2][i]!, stiff: 0.1, gravity: 0.38, drag: 0.17, wind: 1.1,
});

const chains: ChainDef[] = [
  ...Array.from({ length: BACK }, (_, i) => backHair(i)),
  ...Array.from({ length: COAT }, (_, i) => coatTail(i)),
  ...(['R', 'L'] as const).flatMap((s) => [0, 1, 2].map((i) => sleeve(s, i))),
  { id: 'sideR', anchor: (k) => ({ o: at(k.head, 4.2, 3, 7.6), dir: dirAt(k.head, 0.05, -1, 0.08) }), segs: 5, len: 4.6, stiff: 0.16, gravity: 0.3, drag: 0.16, wind: 0.9 },
  { id: 'sideL', anchor: (k) => ({ o: at(k.head, 5.6, 3, -6.4), dir: dirAt(k.head, 0.1, -1, -0.08) }), segs: 5, len: 4.3, stiff: 0.16, gravity: 0.3, drag: 0.16, wind: 0.9 },
  { id: 'bowA', anchor: (k) => ({ o: at({ ...k.hip, o: k.waist }, -7.5, 1, 2), dir: dirAt(k.hip, -0.8, -0.8, 0.2) }), segs: 6, len: 4.6, stiff: 0.1, gravity: 0.28, drag: 0.15, wind: 1.3 },
  { id: 'bowB', anchor: (k) => ({ o: at({ ...k.hip, o: k.waist }, -7.5, 1, -1), dir: dirAt(k.hip, -1, -0.5, 0) }), segs: 6, len: 4.2, stiff: 0.1, gravity: 0.26, drag: 0.15, wind: 1.3 },
  { id: 'tassel', anchor: (k) => ({ o: weaponAt(k, BRUSH.butt), dir: mul(k.wpnDir, -1) }), segs: 4, len: 3.8, stiff: 0.05, gravity: 0.42, drag: 0.12, wind: 1 },
  { id: 'bristle', anchor: (k) => ({ o: weaponAt(k, BRUSH.root), dir: k.wpnDir }), segs: 5, len: (BRUSH.tip - BRUSH.root) / 5, stiff: 0.7, gravity: 0.05, drag: 0.3, wind: 0.4 },
];

/** Point on the brush, `d` px along the shaft from the right hand. */
export function weaponAt(s: Skeleton, d: number): V3 {
  const fore = norm(sub(s.haR, s.elR));
  return mad(mad(s.haR, fore, 2), s.wpnDir, d);
}

const noise = (x: number): number => {
  const v = Math.sin(x * 127.1) * 43758.5453;
  return v - Math.floor(v);
};
/** Ragged ink-wash hem: ivory, then grey wash, then solid ink. */
const inkHem = (u: number, v: number, from: number): number => {
  const n = noise(Math.floor(u * 22)) * 0.13 + noise(Math.floor(u * 9) + 7) * 0.12;
  return v > from + 0.2 + n ? M.ink : v > from + n ? M.wash : M.haori;
};

const limb = (r: Raster, p: Part, a: V3, b: V3, radii: readonly number[], round = true): void => {
  const n = radii.length;
  tube(r, p, radii.map((_, i) => lerp3(a, b, i / (n - 1))), radii, radii, { seg: 10, round });
};

function drawArm(r: Raster, s: Skeleton, ch: ReadonlyMap<string, readonly V3[]>, right: boolean): void {
  const [sh, el, ha] = right ? [s.shR, s.elR, s.haR] : [s.shL, s.elL, s.haL];
  const g = right ? G.armR : G.armL;
  const fore = norm(sub(ha, el));
  const dn = norm(sub(el, sh));
  limb(r, { group: g, mat: M.under }, el, ha, [2.8, 2.7, 2.2]);
  // Sleeve: a bell that opens past the elbow, with a hanging bag of cloth below.
  const inner = mad(sh, s.chest.r, right ? -1.6 : 1.6);
  tube(r, { group: g, mat: M.haori }, [mad(inner, s.chest.u, 0.8), mad(sh, dn, 3), mad(sh, dn, 9), el], [4.4, 5, 5.2, 5.4], [4.2, 4.8, 5, 5.2], { seg: 12, round: true });
  tube(r, { group: g, mat: (_u, v) => (v > 0.86 ? M.obi : M.haori) }, [el, mad(el, fore, 6), mad(el, fore, 12.4)], [5.2, 5.6, 6.4], [5, 5.4, 6.2], { seg: 12, capEnd: false });
  const cols = [0, 1, 2].map((i) => ch.get(`sl${right ? 'R' : 'L'}${i}`)!);
  sheet(r, { group: right ? G.slR : G.slL, mat: (u, v) => (u > 0.93 ? M.obi : inkHem(u + (right ? 0 : 3), v, 0.55)), shade: (u) => (Math.abs(u - 0.45) < 0.05 ? -1 : 0) }, cols);
  const h = right ? G.haR : G.haL;
  const fist = mad(ha, fore, 2);
  const up = norm(cross(cross(fore, [0, 1, 0]), fore));
  const rt = norm(cross(fore, up));
  ellipsoid(r, { group: h, mat: M.skin, shade: (_u, v) => (Math.abs(v - 0.5) < 0.06 ? -1 : 0), bias: 0.8 }, fist, mul(fore, 3.3), mul(up, 3), mul(rt, 3), 10, 7);
}

function drawLeg(r: Raster, hi: V3, kn: V3, an: V3, foot: Frame, right: boolean): void {
  const g = right ? G.legR : G.legL;
  const T = (a: V3, b: V3, t: number): V3 => lerp3(a, b, t);
  // Pleated hakama leg: pleats are painted creases that run with the cloth.
  const pleat = (u: number, v: number): number => {
    const k = (u * 9) % 1;
    return k < 0.14 ? -2 : k > 0.78 && v > 0.25 ? 1 : 0;
  };
  const end = mad(an, foot.u, -1.2);
  tube(r, { group: g, mat: (_u, v) => (v > 0.93 ? M.wash : M.hakama), shade: pleat },
    [mad(hi, [0, 1, 0], 2), T(hi, kn, 0.4), T(hi, kn, 0.85), T(kn, an, 0.25), T(kn, an, 0.62), end],
    [6, 7, 7.4, 8, 8.8, 9.6], [6, 7, 7.2, 7.6, 8.4, 9.2], { seg: 22, axis: foot.f, capEnd: true });
  const f = right ? G.footR : G.footL;
  const F = (x: number, y: number, z = 0): V3 => at(foot, x, y, z);
  tube(r, { group: f, mat: M.tabi }, [F(-2.6, -1.6), F(1, -1.2), F(5, -1.9), F(8.4, -2.6)], [2, 2.5, 2.1, 1.1], [2.2, 2.7, 2.8, 1.6], { seg: 10, axis: foot.u, round: true });
  tube(r, { group: f, mat: M.sandal, noLine: true }, [F(-3.4, -4), F(3, -4), F(9, -4.1)], [0.9, 0.9, 0.7], [2.6, 3.2, 2.2], { seg: 8, axis: foot.u });
}

function drawTorso(r: Raster, s: Skeleton): void {
  const c = s.chest;
  const h = s.hip;
  const W: Frame = { ...h, o: s.waist };
  const f = (u: number): number => Math.min(u, 1 - u);
  const pts: V3[] = [at(h, 0, -4), at(h, 0, 1), at(W, 0, 0), at(c, 0.4, -5), at(c, 1.2, 1.5), at(c, 0.6, 6.6), at(c, 0.1, 10.4), at(c, 0.4, 12.6)];
  const dep = [5.6, 6.2, 4.9, 6, 7.8, 6.6, 4.4, 2.9];
  const wid = [7, 7.6, 6, 7, 8.4, 8.6, 6.8, 3.2];
  tube(r, { group: G.torso, mat: (_u, v) => (v < 0.3 ? M.hakama : v < 0.88 ? M.under : M.skin) }, pts, dep, wid, { seg: 16, axis: c.f });
  // Haori: crossed collar with a teal band.
  tube(r, { group: G.coat, mat: (u, v) => (f(u) < 0.1 - v * 0.07 ? 0 : f(u) < 0.155 - v * 0.055 ? M.obi : M.haori) },
    pts.slice(2), dep.slice(2).map((d) => d + 1.2), wid.slice(2).map((d) => d + 1.2), { seg: 28, axis: c.f, capStart: false, capEnd: false });
  tube(r, { group: G.torso, mat: M.skin }, [at(c, 0.3, 10.5), at(s.head, -1.4, -7)], [2.9, 2.7], undefined, { seg: 10 });
  // Wide obi with a gold cord.
  tube(r, { group: G.obi, mat: (_u, v) => (Math.abs(v - 0.5) < 0.11 ? M.gold : M.obi) }, [at(W, 0, -4), at(W, 0, -3), at(W, 0.2, 3.4), at(W, 0.3, 4.4)], [7.2, 7.6, 7, 6.4], [8.4, 8.8, 8, 7.4], { seg: 18, axis: h.f });
}

function drawHead(r: Raster, s: Skeleton, ch: ReadonlyMap<string, readonly V3[]>): void {
  const h = s.head;
  const ys = [-10.4, -8.4, -5.2, -1.2, 3, 7, 10, 11.6];
  const cx = [4.2, 3, 1.6, 0.6, 0.2, -0.2, -0.4, -0.6];
  const dep = [1.3, 3.9, 6.6, 8.2, 8.8, 8.6, 6.3, 2.4];
  const wid = [1.2, 3.3, 5.9, 7.3, 7.9, 7.7, 5.7, 2.2];
  tube(r, { group: G.head, mat: M.skin }, ys.map((y, i) => at(h, cx[i]!, y)), hs(dep), hs(wid), { seg: 18, axis: h.f });
  const f = (u: number): number => Math.min(u, 1 - u);
  const shine = (u: number, v: number): number => (Math.abs(v - 0.62 - Math.sin(u * 40) * 0.03) < 0.055 && f(u) > 0.1 ? 2 : 0);
  // Smooth crown with a hard-edged fringe line and an angel-ring highlight.
  tube(r, { group: G.hair, mat: (u, v) => (f(u) < 0.235 && v < 0.44 ? 0 : M.hair), shade: shine },
    [-5.4, -1.5, 3, 7, 10.8, 13].map((y) => at(h, -0.8, y)), hs([8.2, 9.7, 10.2, 10, 7.6, 2.8]), hs([7.4, 8.9, 9.4, 9.2, 7, 2.6]), { seg: 28, axis: h.f });
  // Blunt fringe: separate locks so it breaks up cleanly in motion.
  for (const [z, x, w, L] of [[5.8, 6, 4.4, 6.4], [2.8, 8, 4.6, 5.6], [-0.4, 8.8, 4.6, 5.8], [-3.6, 8, 4.4, 5.8], [-6, 6.2, 3.6, 6.6]] as const) {
    const a = at(h, x * 0.92, 7.4, z * 0.95);
    const b = at(h, x * 1.13, 4.2, z * 1.08);
    const d = at(h, x * 1.13, 7.4 - L, z * 1.1);
    tube(r, { group: G.hair, mat: M.hair, bias: 1.6 }, [a, b, d], [w * 0.5, w * 0.52, w * 0.3], [1.2, 1.4, 0.8], { seg: 8, axis: h.r });
  }
  const lock = (pts: readonly V3[], w: number, mat: number, group: number, bias = 0): void => {
    const n = pts.length;
    const rad = pts.map((_, i) => (w / 2) * Math.pow(1 - (i / (n - 1)) * 0.94, 0.6));
    tube(r, { group, mat, bias }, pts, rad, rad.map((x) => x * 0.6), { seg: 8, axis: h.r });
  };
  lock(ch.get('sideL')!, 4.4, M.hair, G.side, 0.5);
  lock(ch.get('sideR')!, 5.2, M.streak, G.side, 1);
  // Gold comb with a vermilion bead.
  tube(r, { group: G.side, mat: M.gold }, [at(h, -5.5, 8, 7.8), at(h, -1.4, 10.4, 6.6)], [1.3, 1.2], [1, 1], { seg: 6 });
  ellipsoid(r, { group: G.side, mat: M.seal }, at(h, -6, 7.4, 8.4), mul(h.f, 1.7), mul(h.u, 1.7), mul(h.r, 1.5), 8, 6);
}

function drawBackHair(r: Raster, s: Skeleton, ch: ReadonlyMap<string, readonly V3[]>): void {
  for (let i = 0; i < BACK; i++) {
    const p = ch.get(`back${i}`)!;
    const n = p.length;
    const w = p.map((_, k) => (k < 2 ? 4 : 4.2 - (k / (n - 1)) * 1.4) * (k === n - 1 ? 0.18 : k === n - 2 ? 0.75 : 1));
    tube(r, { group: G.hair, mat: M.hair, shade: (_u, v) => (Math.abs(v - 0.34 - (i % 2) * 0.05) < 0.045 ? 1 : 0) }, p, w, w.map((x) => x * 0.6), { seg: 8, axis: s.head.r });
  }
}

function drawBrush(r: Raster, s: Skeleton, ch: ReadonlyMap<string, readonly V3[]>): void {
  const W = (d: number): V3 => weaponAt(s, d);
  tube(r, { group: G.wpn, mat: (_u, v) => ((v * 13) % 1 < 0.1 ? M.gold : M.shaft) }, [W(BRUSH.butt), W(0), W(BRUSH.ferrule)], [1.5, 1.6, 1.7], undefined, { seg: 8 });
  tube(r, { group: G.wpn, mat: M.gold }, [W(BRUSH.butt - 2), W(BRUSH.butt + 1.5)], [2.2, 2.2], undefined, { seg: 8 });
  tube(r, { group: G.wpn, mat: M.gold }, [W(BRUSH.ferrule - 1), W(BRUSH.ferrule + 1), W(BRUSH.root)], [2, 3, 3.5], undefined, { seg: 10 });
  const b = ch.get('bristle')!;
  // Loaded bristles: pale root, wet black belly, luminous tip.
  tube(r, { group: G.wpn, mat: (u, v) => (v < 0.2 + noise(Math.floor(u * 7)) * 0.13 ? M.bristle : v > 0.93 ? M.glow : M.ink), shade: (u) => ((u * 5) % 1 < 0.2 ? 1 : 0), noLine: true },
    b, [3.5, 4.9, 5, 4.1, 2.5, 0.4], undefined, { seg: 12 });
  const t = ch.get('tassel')!;
  tube(r, { group: G.tassel, mat: M.seal, shade: (u) => ((u * 4) % 1 < 0.2 ? -1 : 0) }, t, [0.9, 1.6, 2.1, 2.3, 1.8], undefined, { seg: 8 });
}

const OPEN = { near: ['LLLLL.', 'LLLLLL', 'LWPIW.', '.WPIW.', '.WIIW.', '..ss..'], far: ['LLLL.', 'LLLLL', 'WPIL.', 'WPI..', 'WII..', '.s...'] };
const NARROW = { near: ['LLLL..', 'LLLLLL', '.WPIWL', '.WPIW.', '..ss..'], far: ['.LLLL', 'LLLL.', 'WPIL.', 'WPI..', '.s...'] };
const STAMPS: Record<Face, { near: string[]; far: string[]; browN: string[]; browF: string[]; mouth: string[] }> = {
  fight: { ...NARROW, browN: ['.HHHH.'], browF: ['.HHH'], mouth: ['.RRR.'] },
  calm: { ...OPEN, browN: ['.HHHH.'], browF: ['HHH.'], mouth: ['.RRR.'] },
  smile: { ...OPEN, browN: ['.HHHH.'], browF: ['HHH.'], mouth: ['L...L', '.RRR.'] },
  shout: { ...NARROW, browN: ['HHH...', '..HHH.'], browF: ['..HH', 'HH..'], mouth: ['.LLLL', 'LTTTL', 'LMRML', '.LLL.'] },
  grit: { ...NARROW, browN: ['HHH...', '..HHH.'], browF: ['..HH', 'HH..'], mouth: ['LLLL', 'LTTL', 'LLLL'] },
  hurt: { near: ['LL....', '..LLL.', 'LL....'], far: ['..LL', 'LL..', '..LL'], browN: ['...HH.', '.HH...'], browF: ['HH..', '..HH'], mouth: ['.LLL', 'LTTL', '.LL.'] },
  closed: { near: ['L....L', '.LLLL.', 'L.L.L.'], far: ['L..L', '.LL.'], browN: ['.HHHH.'], browF: ['HHH.'], mouth: ['.RRR.'] },
};
const KEY = {
  L: px(M.ink, SHADE.LINE), W: px(M.white, SHADE.SPEC), I: px(M.iris, SHADE.LIGHT), P: px(M.iris, SHADE.DEEP), H: px(M.hair, SHADE.LINE),
  T: px(M.white, SHADE.SPEC), M: px(M.mouth, SHADE.DEEP), R: px(M.mouth, SHADE.LIGHT), s: px(M.skin, SHADE.DARK), D: px(M.ink, SHADE.LINE),
};

export const sumi: CharacterModel = {
  id: 'sumi',
  body,
  chains,
  materials: (() => {
    const m = [] as CharacterModel['materials'] extends readonly (infer T)[] ? T[] : never;
    m[M.skin] = { ramp: ['#7d4650', '#bb7d7c', '#efb9a6', '#ffdcc8', '#fff3e6'], line: '#4a2230' };
    m[M.hair] = { ramp: ['#0b0d1c', '#131830', '#222b4d', '#435686', '#96b4e6'], line: '#05060f' };
    m[M.streak] = { ramp: ['#59628c', '#8f9cc4', '#ccd6ef', '#f1f6ff', '#ffffff'], line: '#262c4a' };
    m[M.haori] = { ramp: ['#58608a', '#8f98c0', '#ced5ea', '#f3f5fd', '#ffffff'], line: '#282c4c' };
    m[M.wash] = { ramp: ['#1d2440', '#2f3a5e', '#53628c', '#7f90b8', '#b3c1df'], line: '#0f1326' };
    m[M.ink] = { ramp: ['#090b18', '#0e1122', '#181d34', '#2b3452', '#566690'], line: '#04050c' };
    m[M.hakama] = { ramp: ['#071a28', '#0c2c3e', '#14475a', '#22707f', '#4db0b2'], line: '#030c14' };
    m[M.under] = { ramp: ['#101430', '#1a2146', '#2a3463', '#42518c', '#6d80bd'], line: '#080a1c' };
    m[M.obi] = { ramp: ['#0a4a52', '#0f717a', '#1aa3a6', '#4fd8cf', '#b4fff0'], line: '#05262e' };
    m[M.gold] = { ramp: ['#6d3a17', '#ab6a20', '#e4a83a', '#ffdc74', '#fff7cf'], line: '#381b0e' };
    m[M.seal] = { ramp: ['#6a121c', '#a81f24', '#e63f30', '#ff7550', '#ffbd96'], line: '#380810' };
    m[M.white] = { ramp: ['#a9b0cc', '#d6dcee', '#f6f9ff', '#ffffff', '#ffffff'] };
    m[M.iris] = { ramp: ['#0a4a5c', '#0f7d8c', '#22b8bc', '#62ebe0', '#c4fff4'] };
    m[M.mouth] = { ramp: ['#5a1424', '#902636', '#c84a50', '#ec7f7a', '#ffb3a6'], line: '#3a0e1c' };
    m[M.sandal] = { ramp: ['#1c0f1c', '#34182a', '#5a2436', '#8c3a44', '#c26a62'], line: '#0f0711' };
    m[M.tabi] = { ramp: ['#6d7499', '#a5adcb', '#dfe4f2', '#fbfcff', '#ffffff'], line: '#33385a' };
    m[M.shaft] = { ramp: ['#3a0f1c', '#631a2a', '#982c38', '#cf5450', '#ffa08a'], line: '#1d060e' };
    m[M.bristle] = { ramp: ['#7a6d78', '#ada0a2', '#dfd5cc', '#fbf6ec', '#ffffff'], line: '#3c3340' };
    m[M.glow] = { ramp: ['#1fd0d6', '#4ff0ea', '#93fff5', '#d2fffa', '#ffffff'], line: '#0f7f92', glow: 0.8 };
    m[M.inkFx] = { ramp: ['#080a16', '#0c0f20', '#12172c', '#1c2340', '#34406a'], line: '#7df5ee', glow: 0.02 };
    m[M.paper] = { ramp: ['#cfe9f2', '#e4f6fa', '#f6fdff', '#ffffff', '#ffffff'], line: '#8fe6ea', glow: 0.55 };
    m[M.sealFx] = { ramp: ['#ff3a24', '#ff5638', '#ff7d58', '#ffa888', '#ffd3c0'], line: '#a81f24', glow: 0.7 };
    return m;
  })(),
  altMaterials: (() => {
    const m = [] as CharacterModel['materials'] extends readonly (infer T)[] ? T[] : never;
    m[M.hair] = { ramp: ['#4d4468', '#7d7298', '#b6abc9', '#e2daee', '#ffffff'], line: '#262038' };
    m[M.streak] = { ramp: ['#5a1430', '#92214a', '#d23c62', '#ff7f8c', '#ffc4bc'], line: '#2e0a1a' };
    m[M.haori] = { ramp: ['#1b1732', '#2c2550', '#473b78', '#6d5fa6', '#a596d6'], line: '#0d0a1c' };
    m[M.hakama] = { ramp: ['#2a0a20', '#4a1132', '#7a1f48', '#b03c62', '#ea7d8c'], line: '#150510' };
    m[M.obi] = { ramp: ['#7a3d14', '#b9701c', '#eda92f', '#ffd65e', '#fff5bd'], line: '#3d1a0e' };
    return m;
  })(),

  draw(r: Raster, s: Skeleton, ch: ReadonlyMap<string, readonly V3[]>, _p: Pose) {
    drawBackHair(r, s, ch);
    drawArm(r, s, ch, false);
    drawLeg(r, s.hiL, s.knL, s.anL, s.footL, false);
    drawLeg(r, s.hiR, s.knR, s.anR, s.footR, true);
    drawTorso(r, s);
    sheet(r, { group: G.tails, mat: (u, v) => (u < 0.035 || u > 0.965 ? M.obi : inkHem(u, v, 0.5)), shade: (u) => ((u * 7.5) % 1 < 0.11 ? -1 : 0) },
      Array.from({ length: COAT }, (_, i) => ch.get(`coat${i}`)!));
    // Obi bow and tails.
    const W: Frame = { ...s.hip, o: s.waist };
    for (const [y, z] of [[4, 1.5], [-3, 1]] as const) {
      ellipsoid(r, { group: G.bow, mat: M.obi }, at(W, -9.4, 1 + y, z), mul(dirAt(s.hip, -1, y * 0.12, 0), 5), mul(dirAt(s.hip, y * 0.12, 1, 0), 3), mul(s.hip.r, 2.4), 10, 6);
    }
    ellipsoid(r, { group: G.bow, mat: M.gold }, at(W, -7.8, 1.2, 2.4), mul(s.hip.f, 1.9), mul(s.hip.u, 2.4), mul(s.hip.r, 2.2), 8, 6);
    for (const id of ['bowA', 'bowB']) {
      const p = ch.get(id)!;
      ribbon(r, { group: G.bow, mat: (_u, v) => (v > 0.88 ? M.gold : M.obi) }, p, p.map((_, i) => 3.4 + i * 0.35));
    }
    drawHead(r, s, ch);
    drawBrush(r, s, ch);
    drawArm(r, s, ch, true);
  },

  face(f, r, s, face) {
    const h = s.head;
    const a = headAngle(h);
    const st = STAMPS[face];
    const put = (x: number, y: number, z: number, rows: string[]): void => {
      if (facesCamera(h, x, 0, z)) stamp(f, r, headPoint(h, x, y, z), rows, KEY, a, G.head);
    };
    put(7.2, -1.9, 3.9, st.near);
    put(7.8, -1.9, -2.8, st.far);
    put(7.4, 1.6, 4.0, st.browN);
    put(8.0, 1.6, -2.8, st.browF);
    put(7.4, -7.1, 1.1, st.mouth);
    put(8.8, -4.2, 0.6, ['.s', 's.']);
    put(7, -4.6, 5.2, ['D']);
  },

  sockets(s) {
    const fR = norm(sub(s.haR, s.elR));
    const fL = norm(sub(s.haL, s.elL));
    return {
      handR: mad(s.haR, fR, 3), handL: mad(s.haL, fL, 3),
      footR: at(s.footR, 6, -2), footL: at(s.footL, 6, -2),
      head: s.head.o, chest: s.chest.o, hip: s.hip.o,
      tip: weaponAt(s, BRUSH.tip), mid: weaponAt(s, BRUSH.ferrule), butt: weaponAt(s, BRUSH.butt),
      shell: add(s.waist, mul(s.hip.f, -7)),
    };
  },
};
