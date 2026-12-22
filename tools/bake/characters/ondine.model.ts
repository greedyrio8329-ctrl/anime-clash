import type { CharacterModel } from '../lib/model.ts';
import { facesCamera, headAngle, headPoint, px, stamp } from '../lib/model.ts';
import { type Part, type Raster, SHADE, ellipsoid, ribbon, sheet, tube } from '../lib/raster.ts';
import type { ChainDef, Face, Proportions, Skeleton } from '../lib/rig.ts';
import { type Frame, type V3, add, at, cross, dirAt, lerp3, mad, mul, norm, sub } from '../lib/vec.ts';

/**
 * ONDINE MARR - the Undertow. Original design, batch A. Tall and narrow: a midnight oilskin coat, a wide-brimmed
 * sou'wester, a silver braid, and a long silver boathook. Palette: midnight blue, sea-glass blue, ivory and silver.
 */

export const M = {
  skin: 1, hair: 2, coat: 3, lining: 4, sea: 5, ivory: 6, silver: 7, pants: 8, belt: 9, boot: 10,
  iris: 11, ink: 12, white: 13, mouth: 14, wrap: 15, hat: 16, glow: 17, foam: 18, deep: 19, rope: 20,
} as const;

const G = {
  torso: 1, head: 2, hair: 3, armR: 4, armL: 5, legR: 6, legL: 7, coat: 8, belt: 9, hook: 10, brR: 11, brL: 12,
  haR: 13, haL: 14, footR: 15, footL: 16, hat: 17, tails: 18, fx: 19, chest: 20, glow: 21, braid: 22, band: 23,
} as const;

const body: Proportions = {
  ankle: 4.8, shin: 27, thigh: 26, hipHalf: 4.6, waist: 7.8, chest: 26, shoulderHalf: 9.4,
  upperArm: 16, foreArm: 15, neck: 4.6, headUp: 15.6, headScale: 1.06,
};
const HS = body.headScale;
const hs = (a: readonly number[]): number[] => a.map((v) => v * HS);

/** Hair locks in head space: base (fwd, up, right), direction, length, width. Silver, pulled back. */
const LOCKS: readonly (readonly [V3, V3, number, number])[] = [
  [[1, 10, 1], [-0.8, 0.9, 0.1], 10, 6],
  [[-3, 10, 3], [-1, 0.6, 0.3], 12, 6],
  [[-6, 7, 5], [-1, 0.2, 0.4], 12, 6],
  [[-4, 9, -4], [-0.9, 0.7, -0.4], 10, 5.5],
  [[-6, 4, -2], [-1, 0.0, -0.1], 9, 5],
];

const backOf = (h: Frame): V3 => at(h, -8.5, 4.5, 2);

const coatRing = 9;
const coatTail = (i: number): ChainDef => {
  // Long oilskin skirt: an open ring from the left front, round the back, to the right front.
  const th = (30 + (i / (coatRing - 1)) * 300) * (Math.PI / 180);
  const c = Math.cos(th);
  const s = Math.sin(th);
  return {
    id: `coat${i}`,
    anchor: (k) => ({ o: at({ ...k.hip, o: k.waist }, c * 6.9, -1, -s * 8.2), dir: dirAt(k.hip, c * 0.55, -1.2, -s * 0.6) }),
    segs: 5, len: 6.2, stiff: 0.3, gravity: 0.45, drag: 0.2, wind: 1, collide: true, pad: 3.2,
  };
};

const chains: ChainDef[] = [
  ...Array.from({ length: coatRing }, (_, i) => coatTail(i)),
  { id: 'tie0', anchor: (k) => ({ o: at(k.head, -4, -6, 8), dir: dirAt(k.head, -1, -0.5, 0.6) }), segs: 4, len: 3.4, stiff: 0.1, gravity: 0.25, drag: 0.14, wind: 1.4 },
  { id: 'tie1', anchor: (k) => ({ o: at(k.head, -4, -6, -8), dir: dirAt(k.head, -1, -0.5, -0.6) }), segs: 4, len: 3.4, stiff: 0.1, gravity: 0.25, drag: 0.14, wind: 1.4 },
  // Braid down the back, from the crown.
  { id: 'braid', anchor: (k) => ({ o: backOf(k.head), dir: dirAt(k.head, -1, -1, 0) }), segs: 8, len: 3.2, stiff: 0.45, gravity: 0.35, drag: 0.2, wind: 1.1 },
  ...LOCKS.map((l, i): ChainDef => ({
    id: `hair${i}`,
    anchor: (k) => ({ o: at(k.head, l[0][0], l[0][1], l[0][2]), dir: dirAt(k.head, l[1][0], l[1][1], l[1][2]) }),
    segs: 3, len: l[2] / 3, stiff: 0.6, gravity: 0.1, drag: 0.25, wind: 0.7,
  })),
  { id: 'ropeA', anchor: (k) => ({ o: at({ ...k.hip, o: k.waist }, 6.5, -3, 2.5), dir: dirAt(k.hip, 0.3, -1, 0.1) }), segs: 3, len: 3.2, stiff: 0.08, gravity: 0.4, drag: 0.15, wind: 0.8, collide: true, pad: 1 },
];

const limb = (r: Raster, p: Part, a: V3, b: V3, radii: readonly number[]): void => {
  const n = radii.length;
  tube(r, p, radii.map((_, i) => lerp3(a, b, i / (n - 1))), radii, radii, { seg: 10, round: true });
};

function drawArm(r: Raster, sh: V3, el: V3, ha: V3, chest: Frame, right: boolean): void {
  const g = right ? G.armR : G.armL;
  const fore = norm(sub(ha, el));
  // Forearm: bare and pale, under a silver bracer.
  limb(r, { group: g, mat: M.skin }, el, ha, [3.6, 3.5, 2.9]);
  // Oilskin sleeve, ivory cuff.
  const dn = norm(sub(el, sh));
  const s0 = mad(sh, chest.r, right ? -2 : 2);
  tube(r, { group: g, mat: (_u, v) => (v > 0.84 ? M.ivory : M.coat), noLine: false },
    [mad(s0, chest.u, 1), mad(sh, dn, 3), mad(sh, dn, 8), mad(sh, dn, 12)], [4.9, 5.7, 5.9, 6.4], [4.6, 5.4, 5.6, 6], { seg: 12 });
  // Silver bracer: two rings and a sea-glass stud.
  const B = (t: number): V3 => mad(el, fore, t);
  tube(r, { group: right ? G.brR : G.brL, mat: M.silver }, [B(4), B(4.6), B(9), B(9.6)], [3.7, 3.9, 3.9, 3.7], undefined, { seg: 10 });
  tube(r, { group: right ? G.brR : G.brL, mat: M.glow, shade: 3, noLine: true }, [B(6.2), B(7)], [2.4, 2.4], undefined, { seg: 8 });
  // Hand, long fingers forward.
  const h = right ? G.haR : G.haL;
  const fist = mad(ha, fore, 2.2);
  const up = norm(cross(cross(fore, [0, 1, 0]), fore));
  const rt = norm(cross(fore, up));
  tube(r, { group: h, mat: M.skin }, [mad(fist, up, -2.8), mad(fist, up, -1.8), mad(fist, up, 0), mad(fist, up, 2)], [2.2, 3.1, 3.3, 2.6], [2, 2.8, 3, 2.3], { seg: 8, axis: fore, round: true });
  ellipsoid(r, { group: h, mat: M.skin, bias: 1 }, add(mad(fist, fore, 1.2), mul(rt, right ? 1.8 : -1.8)), mul(fore, 2), mul(up, 1.1), mul(rt, 1.2), 8, 5);
}

function drawLeg(r: Raster, hi: V3, kn: V3, an: V3, foot: Frame, right: boolean): void {
  const g = right ? G.legR : G.legL;
  const T = (a: V3, b: V3, t: number): V3 => lerp3(a, b, t);
  // Narrow midnight trousers over tall boots.
  tube(r, { group: g, mat: M.pants, shade: (_u, v) => (v > 0.7 && v < 0.78 ? -1 : 0) },
    [mad(hi, [0, 1, 0], 2), T(hi, kn, 0.35), T(hi, kn, 0.75), kn, T(kn, an, 0.25), T(kn, an, 0.5), T(kn, an, 0.6)],
    [5.4, 6.1, 5.9, 5.3, 5.5, 5.2, 3.7], undefined, { seg: 12, round: true });
  tube(r, { group: g, mat: (_u, v) => (v > 0.45 ? M.boot : M.pants), noLine: true }, [T(kn, an, 0.42), an], [4.2, 3.6], [4.2, 3.6], { seg: 10 });
  const f = right ? G.footR : G.footL;
  const F = (x: number, y: number, z = 0): V3 => at(foot, x, y, z);
  tube(r, { group: f, mat: M.boot }, [F(0, 1.5), F(-0.5, -1.5)], [3, 3.2], undefined, { seg: 10, round: true });
  tube(r, { group: f, mat: M.boot }, [F(-3, -2.6), F(0, -2.1), F(5.5, -2.5), F(9.4, -3.2)], [1.9, 2.5, 2.4, 1.6], [2.5, 3, 3.1, 1.7], { seg: 10, axis: foot.u, round: true });
  tube(r, { group: f, mat: M.silver, noLine: true }, [F(-1.5, -4), F(3, -4)], [0.6, 0.6], [2.3, 2.3], { seg: 8, axis: foot.u });
}

function drawTorso(r: Raster, s: Skeleton): void {
  const c = s.chest;
  const h = s.hip;
  const W: Frame = { ...h, o: s.waist };
  const pts: V3[] = [at(h, 0, -4), at(h, 0, 1), at(W, 0, 0), at(c, 0.2, -6), at(c, 0.8, 2), at(c, 0.6, 8), at(c, 0.2, 12), at(c, 0.4, 14)];
  const dep = [4.8, 5.6, 5.2, 6, 7, 6.8, 4.5, 3];
  const wid = [6, 6.9, 6.4, 7.6, 8.9, 9.2, 7.4, 3.6];
  const f = (u: number): number => Math.min(u, 1 - u);
  // Pale lining shows in a narrow strip down the front of the open coat.
  tube(r, { group: G.chest, mat: (_u, v) => (v < 0.24 ? M.pants : M.lining) }, pts, dep, wid, { seg: 14, axis: c.f });
  const cpts = pts.slice(2);
  tube(r, { group: G.coat, mat: (u, v) => (f(u) < 0.07 - v * 0.03 ? M.ivory : f(u) < 0.12 ? M.deep : M.coat) },
    cpts, dep.slice(2).map((d) => d + 1.2), wid.slice(2).map((d) => d + 1.2), { seg: 24, axis: c.f, capStart: false, capEnd: false });
  tube(r, { group: G.torso, mat: M.skin }, [at(c, 0.4, 11), at(s.head, -1.5, -7)], [3.2, 3], undefined, { seg: 10 });
}

function drawHead(r: Raster, s: Skeleton, ch: ReadonlyMap<string, readonly V3[]>): void {
  const h = s.head;
  const ys = [-10, -8.2, -5.2, -1.2, 3, 7, 10, 11.4];
  const cx = [4, 3, 1.6, 0.6, 0.2, -0.2, -0.4, -0.6];
  const dep = [1.6, 4, 6.4, 7.6, 8.1, 7.9, 5.8, 2.2];
  const wid = [1.5, 3.5, 5.9, 7, 7.5, 7.3, 5.4, 2];
  tube(r, { group: G.head, mat: M.skin }, ys.map((y, i) => at(h, cx[i]!, y)), hs(dep), hs(wid), { seg: 18, axis: h.f });
  ellipsoid(r, { group: G.head, mat: M.skin }, at(h, -0.6, -1.2, 7.2), mul(h.f, 1.6), mul(h.u, 2.3), mul(h.r, 1), 8, 6);
  // Silver hair, pulled back from a centre parting.
  tube(r, { group: G.hair, mat: M.hair },
    [-4.4, -1, 3, 7, 10, 11.6].map((y) => at(h, -0.9, y)), hs([7, 8.4, 9, 9, 6.6, 2.4]), hs([6, 7.6, 8.2, 8, 6, 2]), { seg: 24, axis: h.f });
  // Sea-glass band across the forehead.
  tube(r, { group: G.band, mat: M.glow }, [4, 4.6, 6.9].map((y) => at(h, -0.2 + (y - 5) * 0.12, y)), hs([8.8, 9.2, 9]), hs([7.6, 8, 7.8]), { seg: 22, axis: h.f, capStart: false, capEnd: false });
  // Sou'wester: a tall crown and a wide flat brim, both in oilskin.
  const crown = [9.5, 10.5, 11.5].map((y) => at(h, -2, y));
  tube(r, { group: G.hat, mat: M.hat }, crown, hs([8, 8.8, 8.2]), hs([7.4, 8.2, 7.6]), { seg: 22, axis: h.f, capEnd: true });
  ellipsoid(r, { group: G.hat, mat: (_u, v) => (v > 0.7 ? M.ivory : M.hat) }, at(h, 3.6, 8.4), mul(h.f, 1.2), mul(h.u, 0.4), mul(h.r, 12.5), 20, 6);
  const lock = (pts: readonly V3[], w: number, bias: number): void => {
    const n = pts.length;
    const rad = pts.map((_, i) => (w / 2) * Math.pow(1 - i / (n - 1), 0.75) + 0.1);
    tube(r, { group: G.hair, mat: M.hair, bias }, pts, rad, rad.map((x) => x * 0.72), { seg: 8 });
  };
  LOCKS.forEach((l, i) => lock(ch.get(`hair${i}`)!, l[3], 0));
  // Braid: silver with sea-glass ties.
  const braid = ch.get('braid')!;
  tube(r, { group: G.braid, mat: (_u, v) => (Math.floor(v * 6) % 2 ? M.silver : M.hair) }, braid, braid.map((_, i) => 2.6 - (i / (braid.length - 1)) * 0.8), undefined, { seg: 8 });
  for (const t of ['tie0', 'tie1'] as const) {
    const p = ch.get(t)!;
    ribbon(r, { group: G.band, mat: M.glow }, p, p.map((_, i) => 1.6 - i * 0.2));
  }
}

const KEY = {
  L: px(M.ink, SHADE.LINE), W: px(M.white, SHADE.SPEC), I: px(M.iris, SHADE.LIGHT), P: px(M.iris, SHADE.DEEP), H: px(M.hair, SHADE.LINE),
  T: px(M.white, SHADE.SPEC), M: px(M.mouth, SHADE.DEEP), R: px(M.mouth, SHADE.LIGHT), s: px(M.skin, SHADE.DARK),
};
const EYE_OPEN = { near: ['.LLLL.', 'LLLLLL', 'LWPIW.', '.WPIW.', '.WIIW.', '..ss..'], far: ['LLLL.', 'LLLLL', 'WPIL.', 'WPI..', 'WII..', '.s...'] };
const EYE_NARROW = { near: ['LLL...', 'LLLLLL', '.WPIWL', '.WPIW.', '..ss..'], far: ['..LLL', 'LLLL.', 'WPIL.', 'WPI..', '.s...'] };
const STAMPS: Record<Face, { near: string[]; far: string[]; browN: string[]; browF: string[]; mouth: string[] }> = {
  fight: { ...EYE_NARROW, browN: ['HHH...', '..HHHH'], browF: ['..HH', 'HHH.'], mouth: ['LLLLL'] },
  calm: { ...EYE_OPEN, browN: ['.HHHH.', 'H.....'], browF: ['HHH.'], mouth: ['.LLL.', '..s..'] },
  smile: { ...EYE_OPEN, browN: ['.HHHH.', 'H....H'], browF: ['HHH.', '...H'], mouth: ['L....L', 'LTTTTL', '.LRRL.', '..LL..'] },
  shout: { ...EYE_NARROW, browN: ['HHH...', '..HHHH'], browF: ['..HH', 'HHH.'], mouth: ['.LLLL.', 'LTTTTL', 'LMMMML', '.LLLL.'] },
  grit: { ...EYE_NARROW, browN: ['HHH...', '..HHHH'], browF: ['..HH', 'HHH.'], mouth: ['LLLLLL', 'LTTLTL', '.LLLL.'] },
  hurt: { near: ['LL....', '..LLL.', 'LL....'], far: ['..LL', 'LL..', '..LL'], browN: ['....HH', '.HHH..'], browF: ['HH..', '..HH'], mouth: ['.LLLL', 'LTTTL', '.LLL.'] },
  closed: { near: ['L....L', '.LLLL.'], far: ['L..L', '.LL.'], browN: ['.HHHH.'], browF: ['HHH.'], mouth: ['.LLL.'] },
};

const mats = (): CharacterModel['materials'] extends readonly (infer T)[] ? T[] : never => {
  const m = [] as CharacterModel['materials'] extends readonly (infer T)[] ? T[] : never;
  m[M.skin] = { ramp: ['#3a2430', '#7a5160', '#b98a86', '#e6bcae', '#fbe2d4'], line: '#24141e' };
  m[M.hair] = { ramp: ['#33354a', '#5c6078', '#8d93ab', '#c4c9d8', '#eef1f8'], line: '#1c1d2c' };
  m[M.coat] = { ramp: ['#070f26', '#0c1d44', '#152f66', '#21478f', '#3c68b4'], line: '#040816' };
  m[M.lining] = { ramp: ['#06101f', '#0b1a33', '#122b50', '#1c3e6e', '#2d5a8c'], line: '#040a14' };
  m[M.deep] = { ramp: ['#03060e', '#050b18', '#0a1530', '#132545', '#1d3560'], line: '#02040a' };
  m[M.sea] = { ramp: ['#1b5c5c', '#2a8a86', '#4fb9b0', '#9fe3d4', '#e4fff6'], line: '#0b2d33' };
  m[M.ivory] = { ramp: ['#8f8777', '#c2b9a4', '#e6dfcc', '#f8f4e6', '#ffffff'], line: '#4a4438' };
  m[M.silver] = { ramp: ['#4d5563', '#7d8797', '#b2bbc8', '#dfe6ef', '#ffffff'], line: '#262b35' };
  m[M.pants] = { ramp: ['#050a1a', '#0a1430', '#122250', '#1d3370', '#2e4a8c'], line: '#03060f' };
  m[M.belt] = { ramp: ['#1a1310', '#2d221b', '#4a3a2e', '#6e5a48', '#94806b'], line: '#0c0908' };
  m[M.boot] = { ramp: ['#08080f', '#12121c', '#1f2030', '#33354a', '#54566f'], line: '#040409' };
  m[M.white] = { ramp: ['#a9a3bd', '#d8d4e4', '#f7f5fb', '#ffffff', '#ffffff'] };
  m[M.iris] = { ramp: ['#0c3c4a', '#15687a', '#22a0a8', '#5fd8d2', '#b8f6f0'] };
  m[M.ink] = { ramp: ['#0a1020', '#0a1020', '#0a1020', '#18223a', '#18223a'], line: '#0a1020' };
  m[M.mouth] = { ramp: ['#3a1620', '#6a2430', '#9a3e44', '#c96a68', '#f09a92'], line: '#2a0e16' };
  m[M.wrap] = { ramp: ['#7b8290', '#a9b0bd', '#d4d9e2', '#eef1f6', '#ffffff'], line: '#33384a' };
  m[M.hat] = { ramp: ['#060d22', '#0c1b3c', '#162e5c', '#24457c', '#3a5f98'], line: '#03060f' };
  m[M.glow] = { ramp: ['#0f4f58', '#1b7d86', '#3ab9bc', '#7fe6dc', '#e2fff8'], line: '#06262c', glow: 0.8 };
  m[M.foam] = { ramp: ['#7fb0bb', '#b4d8df', '#e2f4f6', '#f7feff', '#ffffff'], line: '#2e5a64', glow: 0.5 };
  m[M.rope] = { ramp: ['#5c4d3c', '#8c7757', '#bda27a', '#e0c79c', '#f7e9c8'], line: '#2a2218' };
  return m;
};

export const ondine: CharacterModel = {
  id: 'ondine',
  body,
  chains,
  materials: mats(),
  altMaterials: [],

  draw(r, s, ch) {
    drawArm(r, s.shL, s.elL, s.haL, s.chest, false);
    drawLeg(r, s.hiL, s.knL, s.anL, s.footL, false);
    drawLeg(r, s.hiR, s.knR, s.anR, s.footR, true);
    drawTorso(r, s);

    // Long oilskin skirt.
    const cols = Array.from({ length: coatRing }, (_, i) => ch.get(`coat${i}`)!);
    sheet(r, { group: G.tails, mat: (u, v) => (v > 0.88 || u < 0.05 || u > 0.95 ? M.ivory : M.coat) }, cols);

    // Belt with a rope coil and a sea-glass lantern on the back hip.
    const W: Frame = { ...s.hip, o: s.waist };
    const ring: V3[] = Array.from({ length: 17 }, (_, i) => {
      const t = (i / 16) * Math.PI * 2;
      return at(W, Math.cos(t) * 7.4, -2.2, Math.sin(t) * 8.6);
    });
    tube(r, { group: G.belt, mat: M.belt }, ring, ring.map(() => 1.8), undefined, { seg: 8 });
    const ra = ch.get('ropeA')!;
    tube(r, { group: G.belt, mat: M.rope }, ra, ra.map((_, i) => 1.2 + (i / (ra.length - 1)) * 0.7), undefined, { seg: 7 });
    const lantern = at(W, -7.8, -6.2, 6.8);
    ellipsoid(r, { group: G.glow, mat: (_u, v) => (Math.abs(v - 0.5) < 0.12 ? M.silver : M.glow) }, lantern, mul(s.hip.f, 4.4), mul(s.hip.u, 4.8), mul(s.hip.r, 4.4), 14, 10);

    drawHead(r, s, ch);

    // Boathook, held in the right hand: a long silver shaft with a hook at the tip.
    const fore = norm(sub(s.haR, s.elR));
    const up = norm(cross(cross(fore, [0, 1, 0]), fore));
    const butt = mad(s.haR, fore, -12);
    const tip = mad(s.haR, fore, 66);
    tube(r, { group: G.hook, mat: M.silver }, [butt, mad(s.haR, fore, 10), mad(s.haR, fore, 40), tip], [1.5, 1.5, 1.4, 1.2], undefined, { seg: 8 });
    const hookPts = [tip, mad(mad(tip, fore, 3), up, 4), mad(mad(tip, fore, 1), up, 8.5), mad(tip, up, 8)];
    tube(r, { group: G.hook, mat: M.silver }, hookPts, [1.5, 1.6, 1.5, 1.2], undefined, { seg: 8 });
    tube(r, { group: G.hook, mat: M.glow, noLine: true }, [mad(s.haR, fore, 30), mad(s.haR, fore, 36)], [1.4, 1.4], undefined, { seg: 6 });

    drawArm(r, s.shR, s.elR, s.haR, s.chest, true);
  },

  face(f, r, s, face) {
    const h = s.head;
    const a = headAngle(h);
    const st = STAMPS[face];
    const put = (x: number, y: number, z: number, rows: string[]): void => {
      if (facesCamera(h, x, 0, z)) stamp(f, r, headPoint(h, x, y, z), rows, KEY, a, G.head);
    };
    put(6.8, -1.4, 3.8, st.near);
    put(7.6, -1.4, -2.6, st.far);
    put(6.9, 2.0, 3.9, st.browN);
    put(7.8, 2.0, -2.5, st.browF);
    put(7, -6.6, 1.1, st.mouth);
    put(8.6, -4, 0.6, ['.s', 's.']);
  },

  sockets(s) {
    const fR = norm(sub(s.haR, s.elR));
    const fL = norm(sub(s.haL, s.elL));
    return {
      handR: mad(s.haR, fR, 3), handL: mad(s.haL, fL, 3),
      hook: mad(s.haR, fR, 66),
      footR: at(s.footR, 7, -2), footL: at(s.footL, 7, -2),
      head: s.head.o, chest: s.chest.o, hip: s.hip.o,
      muzzleR: mad(s.haR, fR, -2), muzzleL: mad(s.haL, fL, -2),
      lantern: add(s.waist, mul(s.hip.f, -7)),
    };
  },
};
