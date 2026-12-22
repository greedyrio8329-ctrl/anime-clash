import type { CharacterModel } from '../lib/model.ts';
import { facesCamera, headAngle, headPoint, px, stamp } from '../lib/model.ts';
import { type Part, type Raster, SHADE, ellipsoid, ribbon, sheet, tube } from '../lib/raster.ts';
import type { Face, Proportions, Skeleton } from '../lib/rig.ts';
import { type Frame, type V3, add, at, cross, lerp3, mad, mul, norm, sub } from '../lib/vec.ts';

/**
 * OREN PELL - the Quarrymason. Original design, batch A. Broad and low: a rust leather apron over a grey work shirt,
 * rolled sleeves, bare dusted forearms, a stone hammer in the right hand and a chisel on the left bracer.
 * Palette: slate grey, ochre and rust.
 */

export const M = {
  skin: 1, hair: 2, shirt: 3, shirtDeep: 4, apron: 5, apronDeep: 6, ochre: 7, slate: 8, pants: 9, boot: 10,
  stone: 11, steel: 12, iris: 13, ink: 14, white: 15, mouth: 16, dust: 17, rust: 18, stitch: 19, glint: 20,
} as const;

const G = {
  torso: 1, head: 2, hair: 3, armR: 4, armL: 5, legR: 6, legL: 7, apron: 8, belt: 9, hammer: 10, chisel: 11,
  haR: 12, haL: 13, footR: 14, footL: 15, tails: 16, fx: 17, chest: 18, brow: 19, pouch: 20,
} as const;

const body: Proportions = {
  ankle: 5.2, shin: 24, thigh: 25, hipHalf: 6.4, waist: 9, chest: 27, shoulderHalf: 12.4,
  upperArm: 17.5, foreArm: 16.5, neck: 6, headUp: 15, headScale: 1.1,
};
const HS = body.headScale;
const hs = (a: readonly number[]): number[] => a.map((v) => v * HS);

const limb = (r: Raster, p: Part, a: V3, b: V3, radii: readonly number[]): void => {
  const n = radii.length;
  tube(r, p, radii.map((_, i) => lerp3(a, b, i / (n - 1))), radii, radii, { seg: 12, round: true });
};

function drawArm(r: Raster, sh: V3, el: V3, ha: V3, chest: Frame, right: boolean): void {
  const g = right ? G.armR : G.armL;
  const fore = norm(sub(ha, el));
  // Bare, thick forearm with dust on it.
  limb(r, { group: g, mat: (_u, v) => (v > 0.7 ? M.dust : M.skin) }, el, ha, [5.2, 5.4, 4.6]);
  // Rolled shirt sleeve over the upper arm.
  const dn = norm(sub(el, sh));
  const s0 = mad(sh, chest.r, right ? -2 : 2);
  tube(r, { group: g, mat: (_u, v) => (v > 0.7 ? M.shirtDeep : M.shirt) },
    [mad(s0, chest.u, 1), mad(sh, dn, 3), mad(sh, dn, 9), mad(sh, dn, 13)], [6.9, 7.8, 7.8, 7.2], [6.4, 7.2, 7.2, 6.8], { seg: 14 });
  // Leather wrist guard with ochre stitching.
  const B = (t: number): V3 => mad(el, fore, t);
  tube(r, { group: right ? G.brow : G.pouch, mat: M.apronDeep }, [B(9), B(13)], [5.6, 5.8], undefined, { seg: 12 });
  tube(r, { group: right ? G.brow : G.pouch, mat: M.ochre, noLine: true }, [B(10.6), B(11.4)], [5.9, 5.9], undefined, { seg: 12 });
  // Fist: broad, knuckles forward.
  const h = right ? G.haR : G.haL;
  const fist = mad(ha, fore, 2.6);
  const up = norm(cross(cross(fore, [0, 1, 0]), fore));
  const rt = norm(cross(fore, up));
  ellipsoid(r, { group: h, mat: (_u, v) => (v > 0.6 ? M.dust : M.skin), bias: 1 }, add(mad(fist, fore, 1), mul(rt, right ? 1.4 : -1.4)), mul(fore, 3), mul(up, 3.6), mul(rt, 3.4), 10, 6);
}

function drawLeg(r: Raster, hi: V3, kn: V3, an: V3, foot: Frame, right: boolean): void {
  const g = right ? G.legR : G.legL;
  const T = (a: V3, b: V3, t: number): V3 => lerp3(a, b, t);
  // Heavy work trousers, cuffs tucked into boots.
  tube(r, { group: g, mat: M.pants, shade: (_u, v) => (v > 0.5 && v < 0.58 ? -1 : 0) },
    [mad(hi, [0, 1, 0], 2), T(hi, kn, 0.35), T(hi, kn, 0.75), kn, T(kn, an, 0.25), T(kn, an, 0.5), T(kn, an, 0.6)],
    [8.2, 9.6, 9.2, 8, 7.4, 7.2, 5.4], undefined, { seg: 12, round: true });
  tube(r, { group: g, mat: M.boot, noLine: true }, [T(kn, an, 0.45), an], [6, 5.4], [6, 5.4], { seg: 10 });
  const f = right ? G.footR : G.footL;
  const F = (x: number, y: number, z = 0): V3 => at(foot, x, y, z);
  // Broad, flat work boot with a steel toe.
  tube(r, { group: f, mat: M.boot }, [F(0, 2), F(-0.5, -2)], [4.4, 4.6], undefined, { seg: 10, round: true });
  tube(r, { group: f, mat: M.boot }, [F(-4, -3.2), F(0, -2.6), F(6, -3), F(11, -3.8)], [2.6, 3.4, 3.2, 2.2], [3.4, 4.2, 4.2, 2.4], { seg: 10, axis: foot.u, round: true });
  tube(r, { group: f, mat: M.steel, noLine: true }, [F(7, -4.6), F(11, -4.4)], [1.1, 1.1], [3.2, 3.2], { seg: 8, axis: foot.u });
}

function drawTorso(r: Raster, s: Skeleton): void {
  const c = s.chest;
  const h = s.hip;
  const W: Frame = { ...h, o: s.waist };
  const pts: V3[] = [at(h, 0, -5), at(h, 0, 1), at(W, 0, 0), at(c, 0.2, -6), at(c, 0.8, 2), at(c, 0.6, 8), at(c, 0.2, 12), at(c, 0.4, 14)];
  const dep = [7, 8, 7.2, 8.6, 10, 9.4, 6.4, 4];
  const wid = [8.8, 9.6, 9, 10.4, 12, 12.2, 9.6, 4.6];
  // Grey work shirt, opened at the neck.
  tube(r, { group: G.chest, mat: (_u, v) => (v < 0.2 ? M.pants : M.shirt) }, pts, dep, wid, { seg: 16, axis: c.f });
  tube(r, { group: G.torso, mat: M.skin }, [at(c, 0.4, 11), at(s.head, -1.5, -7)], [4.6, 4.2], undefined, { seg: 10 });
}

/** Leather apron: a broad panel down the front, with a tail hanging to the knee. */
function drawApron(r: Raster, s: Skeleton, ch: ReadonlyMap<string, readonly V3[]>): void {
  const h = s.hip;
  const W: Frame = { ...h, o: s.waist };
  const top = at(s.chest, 0.4, -1, 0);
  const pts = [top, at(W, 0.6, -2, 0), at(h, 2.8, -6, 0), at(h, 4.6, -18, 0)];
  const rad = [9.6, 10.8, 11.6, 11.8];
  // One curve per width line across the apron, from the left edge to the right edge.
  const widths = [0, 0.25, 0.5, 0.75, 1];
  const cols = widths.map((w) => pts.map((p, i) => lerp3(mad(p, s.chest.r, -rad[i]!), mad(p, s.chest.r, rad[i]!), w)));
  sheet(r, { group: G.apron, mat: (u, v) => (v > 0.95 || u < 0.04 || u > 0.96 ? M.stitch : M.apron) }, cols);
  // Belt with a stone pouch and a chisel case on the right hip.
  const ring: V3[] = Array.from({ length: 17 }, (_, i) => {
    const t = (i / 16) * Math.PI * 2;
    return at(W, Math.cos(t) * 9.4, -2.4, Math.sin(t) * 10.2);
  });
  tube(r, { group: G.belt, mat: M.apronDeep }, ring, ring.map(() => 2.4), undefined, { seg: 8 });
  ellipsoid(r, { group: G.pouch, mat: M.apronDeep }, at(W, -9.4, -6, 5.6), mul(s.hip.f, 5.4), mul(s.hip.u, 4.6), mul(s.hip.r, 4.6), 12, 8);
  ribbon(r, { group: G.pouch, mat: M.ochre }, ch.get('apronTie') ?? [at(W, -9, -2, 9), at(W, -11, 2, 10)], [1.6, 1.4]);
}

function drawHead(r: Raster, s: Skeleton): void {
  const h = s.head;
  const ys = [-10.5, -8.6, -5.2, -1.2, 3.2, 7.2, 10.2, 11.6];
  const cx = [4, 3.2, 1.8, 0.8, 0.4, 0, -0.2, -0.6];
  const dep = [2, 4.8, 7.6, 9, 9.4, 9.2, 7, 2.6];
  const wid = [1.7, 4.2, 7.2, 8.6, 9.2, 9, 6.6, 2.4];
  tube(r, { group: G.head, mat: M.skin }, ys.map((y, i) => at(h, cx[i]!, y)), hs(dep), hs(wid), { seg: 18, axis: h.f });
  // Heavy jaw and ears.
  ellipsoid(r, { group: G.head, mat: M.skin }, at(h, -0.6, -1.4, 7.6), mul(h.f, 1.8), mul(h.u, 2.4), mul(h.r, 1.2), 8, 6);
  // Cropped hair, grey with stone dust.
  const front = (u: number): number => Math.min(u, 1 - u);
  tube(r, { group: G.hair, mat: (u, v) => (front(u) < 0.2 && v < 0.5 ? M.hair : M.hair) },
    [-4.6, -1, 3, 7, 10.4, 12].map((y) => at(h, -0.9, y)), hs([8, 9.4, 10, 10, 7.4, 2.8]), hs([7.6, 8.8, 9.2, 9, 6.8, 2.6]), { seg: 24, axis: h.f });
  // Brow ridge, painted with dust.
  ellipsoid(r, { group: G.brow, mat: (_u, v) => (v > 0.5 ? M.dust : M.skin) }, at(h, 6.4, 3.6, 0), mul(h.f, 2), mul(h.u, 1.2), mul(h.r, 7.4), 10, 6);
  // Short beard along the jaw.
  tube(r, { group: G.hair, mat: M.dust }, [at(h, 2, -6, 6), at(h, 4, -8.4, 2), at(h, 2, -8.4, -2)], hs([3.8, 3.6, 3]), hs([3.4, 3.2, 2.8]), { seg: 12, axis: h.f });
}

const KEY = {
  L: px(M.ink, SHADE.LINE), W: px(M.white, SHADE.SPEC), I: px(M.iris, SHADE.LIGHT), P: px(M.iris, SHADE.DEEP), H: px(M.hair, SHADE.LINE),
  T: px(M.white, SHADE.SPEC), M: px(M.mouth, SHADE.DEEP), R: px(M.mouth, SHADE.LIGHT), s: px(M.skin, SHADE.DARK),
};
const EYE_OPEN = { near: ['.LLLL.', 'LLLLLL', 'LWPIW.', '.WPIW.', '.WIIW.', '..ss..'], far: ['LLLL.', 'LLLLL', 'WPIL.', 'WPI..', 'WII..', '.s...'] };
const EYE_NARROW = { near: ['LLLLL.', 'LLLLLL', '.WPIWL', '.WPIW.', '..ss..'], far: ['.LLLL', 'LLLLL', 'WPIL.', 'WPI..', '.s...'] };
const STAMPS: Record<Face, { near: string[]; far: string[]; browN: string[]; browF: string[]; mouth: string[] }> = {
  fight: { ...EYE_NARROW, browN: ['HHHHH.', '.HHHHH'], browF: ['.HHH', 'HHHH'], mouth: ['LLLLLL', 'LTTLLL'] },
  calm: { ...EYE_OPEN, browN: ['.HHHH.', 'H.....'], browF: ['HHH.'], mouth: ['.LLLL.'] },
  smile: { ...EYE_OPEN, browN: ['.HHHH.', 'H....H'], browF: ['HHH.', '...H'], mouth: ['L....L', 'LTTTTL', '.LRRL.', '..LL..'] },
  shout: { ...EYE_NARROW, browN: ['HHHHH.', '.HHHHH'], browF: ['.HHH', 'HHHH'], mouth: ['.LLLL.', 'LTTTTL', 'LMMMML', '.LLLL.'] },
  grit: { ...EYE_NARROW, browN: ['HHHHH.', '.HHHHH'], browF: ['.HHH', 'HHHH'], mouth: ['LLLLLL', 'LTTLTL', '.LLLL.'] },
  hurt: { near: ['LL....', '..LLL.', 'LL....'], far: ['..LL', 'LL..', '..LL'], browN: ['....HH', '.HHH..'], browF: ['HH..', '..HH'], mouth: ['.LLLL', 'LTTTL', '.LLL.'] },
  closed: { near: ['L....L', '.LLLL.'], far: ['L..L', '.LL.'], browN: ['.HHHH.'], browF: ['HHH.'], mouth: ['.LLL.'] },
};

const mats = (): CharacterModel['materials'] extends readonly (infer T)[] ? T[] : never => {
  const m = [] as CharacterModel['materials'] extends readonly (infer T)[] ? T[] : never;
  m[M.skin] = { ramp: ['#4a2a22', '#7e4a3a', '#b57a5e', '#dca07e', '#f4c8a4'], line: '#2a140e' };
  m[M.hair] = { ramp: ['#1e2024', '#33373e', '#50565f', '#7a818c', '#a8b0bb'], line: '#101216' };
  m[M.shirt] = { ramp: ['#2a2f38', '#3b424d', '#56606e', '#7a8493', '#a4aebb'], line: '#15181e' };
  m[M.shirtDeep] = { ramp: ['#1a1d24', '#262a33', '#363c47', '#4e5664', '#6c7584'], line: '#0e1014' };
  m[M.apron] = { ramp: ['#2e1a12', '#4f2c1c', '#78462b', '#a06a40', '#c99266'], line: '#1a0d08' };
  m[M.apronDeep] = { ramp: ['#1c0f0a', '#2e1a12', '#432619', '#5e3822', '#7a4e30'], line: '#100704' };
  m[M.ochre] = { ramp: ['#6a4312', '#9a6420', '#c98a2e', '#e8b25c', '#fbe0a6'], line: '#3a2408' };
  m[M.slate] = { ramp: ['#20242c', '#2e333e', '#444b59', '#616a7b', '#838c9e'], line: '#0e1116' };
  m[M.pants] = { ramp: ['#1a1e26', '#262c37', '#353d4c', '#4b5566', '#6b778a'], line: '#0c0f15' };
  m[M.boot] = { ramp: ['#0c0b0a', '#171514', '#24211e', '#3a3530', '#57504a'], line: '#050505' };
  m[M.stone] = { ramp: ['#3c3a40', '#5a5760', '#7d7a85', '#a5a2ab', '#d0ced4'], line: '#1f1d23' };
  m[M.steel] = { ramp: ['#44494f', '#6a7078', '#959ca6', '#c9cfd8', '#ffffff'], line: '#23272c' };
  m[M.white] = { ramp: ['#a9a3bd', '#d8d4e4', '#f7f5fb', '#ffffff', '#ffffff'] };
  m[M.iris] = { ramp: ['#2a1a0c', '#4a2e14', '#7a4e1e', '#b07a2c', '#e0b054'] };
  m[M.ink] = { ramp: ['#120c0a', '#120c0a', '#120c0a', '#22180f', '#22180f'], line: '#120c0a' };
  m[M.mouth] = { ramp: ['#3e1a14', '#6a2a20', '#94412e', '#c46a48', '#e89a72'], line: '#2a100c' };
  m[M.dust] = { ramp: ['#7a7470', '#a29c96', '#c8c2ba', '#e6e0d6', '#fbf7ef'], line: '#4a4642' };
  m[M.rust] = { ramp: ['#3c1408', '#6e2810', '#9c4418', '#c86a2e', '#e89a58'], line: '#220a04' };
  m[M.stitch] = { ramp: ['#8c5a1a', '#b07a2a', '#d09a40', '#eac070', '#fbe6b0'], line: '#3a2408' };
  m[M.glint] = { ramp: ['#7a5a2e', '#b08240', '#d8a85a', '#f4d28a', '#fff6d2'], line: '#3a2a14', glow: 0.3 };
  return m;
};

export const oren: CharacterModel = {
  id: 'oren',
  body,
  chains: [],
  materials: mats(),
  altMaterials: [],

  draw(r, s, ch) {
    drawArm(r, s.shL, s.elL, s.haL, s.chest, false);
    drawLeg(r, s.hiL, s.knL, s.anL, s.footL, false);
    drawLeg(r, s.hiR, s.knR, s.anR, s.footR, true);
    drawTorso(r, s);
    drawApron(r, s, ch);
    drawHead(r, s);

    // Stone hammer in the right hand: a short ash handle and a squared stone head.
    const fore = norm(sub(s.haR, s.elR));
    const up = norm(cross(cross(fore, [0, 1, 0]), fore));
    const rt = norm(cross(fore, up));
    tube(r, { group: G.hammer, mat: M.rust }, [mad(s.haR, fore, -6), mad(s.haR, fore, 14), mad(s.haR, fore, 34)], [1.8, 1.8, 1.7], undefined, { seg: 8 });
    const head = mad(s.haR, fore, 34);
    ellipsoid(r, { group: G.hammer, mat: (_u, v) => (v > 0.5 ? M.glint : M.stone) }, head, mul(fore, 6.4), mul(up, 4.6), mul(rt, 5.2), 10, 6);

    // Chisel strapped along the left forearm.
    const forL = norm(sub(s.haL, s.elL));
    tube(r, { group: G.chisel, mat: M.steel }, [mad(s.haL, forL, -2), mad(s.haL, forL, 14), mad(s.haL, forL, 26)], [1.3, 1.4, 1], undefined, { seg: 6 });

    drawArm(r, s.shR, s.elR, s.haR, s.chest, true);
  },

  face(f, r, s, face) {
    const h = s.head;
    const a = headAngle(h);
    const st = STAMPS[face];
    const put = (x: number, y: number, z: number, rows: string[]): void => {
      if (facesCamera(h, x, 0, z)) stamp(f, r, headPoint(h, x, y, z), rows, KEY, a, G.head);
    };
    put(7.8, -1.6, 4.4, st.near);
    put(8.6, -1.6, -3.2, st.far);
    put(7.8, 2.4, 4.6, st.browN);
    put(8.8, 2.4, -3, st.browF);
    put(8.2, -7.4, 1.2, st.mouth);
    put(9.4, -4.2, 0.6, ['.s', 's.']);
  },

  sockets(s) {
    const fR = norm(sub(s.haR, s.elR));
    const fL = norm(sub(s.haL, s.elL));
    return {
      handR: mad(s.haR, fR, 3), handL: mad(s.haL, fL, 3),
      hammer: mad(s.haR, fR, 34), chisel: mad(s.haL, fL, 26),
      footR: at(s.footR, 8, -2), footL: at(s.footL, 8, -2),
      head: s.head.o, chest: s.chest.o, hip: s.hip.o,
      muzzleR: mad(s.haR, fR, -2), muzzleL: mad(s.haL, fL, -2),
      dust: add(s.waist, mul(s.hip.f, -6)),
    };
  },
};
