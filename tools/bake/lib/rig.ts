import { type Frame, type V3, DEG, add, at, dirAt, dist, frame, ik2, lerp, mad, mul, norm, rotAxis, sub, turn } from './vec.ts';

/** Body measurements in output pixels. */
export interface Proportions {
  ankle: number;
  shin: number;
  thigh: number;
  hipHalf: number;
  /** Pelvis centre to waist, and waist to shoulder line. */
  waist: number;
  chest: number;
  shoulderHalf: number;
  upperArm: number;
  foreArm: number;
  neck: number;
  /** Neck base to head centre. */
  headUp: number;
  /** Head size multiplier; the head frame's axes carry it, so head-space points scale for free. */
  headScale: number;
}

export type Face = 'fight' | 'calm' | 'shout' | 'hurt' | 'smile' | 'closed' | 'grit';

/**
 * A pose is a small set of intentions (where the hips, hands and feet are); IK resolves the limbs.
 * Angles are degrees. Positions are pixels in root space: x forward, y up from the ground, z to camera.
 */
export interface Pose {
  /** Whole-body offset. */
  root: readonly [number, number];
  /** Whole-body turn about the pelvis: yaw, pitch (forward), roll. */
  spin: readonly [number, number, number];
  /** Pelvis: x, height, yaw to camera, pitch, roll. */
  hip: readonly [number, number, number, number, number];
  /** Spine: lean forward, twist to camera, side bend. */
  spine: readonly [number, number, number];
  /** Head, relative to the chest: nod down, look to camera, tip. */
  head: readonly [number, number, number];
  rh: V3;
  lh: V3;
  /** Elbow swivel. */
  re: number;
  le: number;
  /** Ankles: x, y, z, toe-down pitch, yaw to camera. */
  rf: readonly [number, number, number, number, number];
  lf: readonly [number, number, number, number, number];
  rk: number;
  lk: number;
  /** Weapon: screen angle, tilt to camera, left-hand grip distance, left hand attached 0..1. */
  wpn: readonly [number, number, number, number];
  /** Relative wind that drives hair and cloth. */
  wind: readonly [number, number];
  /** Squash and stretch. */
  sq: readonly [number, number];
  face: Face;
}

export type PoseEdit = Partial<Pose>;

export const pose = (base: Pose, ...edits: PoseEdit[]): Pose => Object.assign({}, base, ...edits) as Pose;

const lerpArr = (a: readonly number[], b: readonly number[], t: number): number[] => a.map((v, i) => lerp(v, b[i]!, t));

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(a) as (keyof Pose)[]) {
    const va = a[k];
    const vb = b[k];
    if (typeof va === 'number') out[k] = lerp(va, vb as number, t);
    else if (typeof va === 'string') out[k] = t < 0.5 ? va : vb;
    else out[k] = lerpArr(va as readonly number[], vb as readonly number[], t);
  }
  return out as unknown as Pose;
}

/** Shift hips, hands and head together (weight shifts, breathing). */
export function shift(p: Pose, dx: number, dy: number): Pose {
  return {
    ...p,
    hip: [p.hip[0] + dx, p.hip[1] + dy, p.hip[2], p.hip[3], p.hip[4]],
    rh: [p.rh[0] + dx, p.rh[1] + dy, p.rh[2]],
    lh: [p.lh[0] + dx, p.lh[1] + dy, p.lh[2]],
  };
}

export interface Skeleton {
  hip: Frame;
  waist: V3;
  chest: Frame;
  neck: V3;
  head: Frame;
  shR: V3; elR: V3; haR: V3;
  shL: V3; elL: V3; haL: V3;
  hiR: V3; knR: V3; anR: V3; footR: Frame;
  hiL: V3; knL: V3; anL: V3; footL: Frame;
  /** Weapon line; meaningful only for armed models. */
  wpnDir: V3;
}

export function solve(p: Pose, m: Proportions): Skeleton {
  const root = frame([0, 0, 0]);
  const [sx, sy] = p.sq;
  const hip = turn(root, p.hip[2], p.hip[3], p.hip[4], [p.hip[0], p.hip[1] * sy, 0]);
  const waist = at(hip, 0, m.waist * sy, 0);
  const mid = turn({ ...hip, o: waist }, p.spine[1] * 0.5, p.spine[0] * 0.5, p.spine[2] * 0.5);
  const chestO = at(mid, 0, m.chest * 0.45 * sy, 0);
  const chest = turn({ ...mid, o: chestO }, p.spine[1] * 0.5, p.spine[0] * 0.5, p.spine[2] * 0.5);
  const neck = at(chest, 0.5, m.chest * 0.55 * sy, 0);
  const headTurn = turn({ ...chest, o: neck }, p.head[1], p.head[0], p.head[2]);
  const headO = at(headTurn, 1.2, m.headUp, 0);
  const hs = m.headScale;
  const head: Frame = { o: headO, f: mul(headTurn.f, hs), u: mul(headTurn.u, hs), r: mul(headTurn.r, hs) };

  // Shoulders glide toward their hand, so reaches use the whole upper body instead of a hinge.
  const shY = m.chest * 0.55 * sy - 3;
  const glide = (sh: V3, hand: V3, amt: number): V3 => {
    const d = sub(hand, sh);
    const reach = Math.hypot(d[0], d[1], d[2]) / (m.upperArm + m.foreArm);
    return mad(sh, norm(d), Math.min(3.2, Math.max(0, reach - 0.62) * amt));
  };
  const shR0 = at(chest, 0, shY, m.shoulderHalf * sx);
  const shL0 = at(chest, 0, shY, -m.shoulderHalf * sx);
  const shR = glide(shR0, p.rh, 7);

  const wa = p.wpn[0] * DEG;
  const wt = p.wpn[1] * DEG;
  let wpnDir: V3 = [Math.cos(wa) * Math.cos(wt), Math.sin(wa) * Math.cos(wt), Math.sin(wt)];

  const arm = (s: V3, target: V3, side: 1 | -1, swivel: number): { mid: V3; end: V3 } => {
    let pole = dirAt(chest, -0.55, -1, 0.45 * side);
    if (swivel) pole = rotAxis(pole, norm(sub(target, s)), swivel * DEG * side);
    return ik2(s, target, m.upperArm, m.foreArm, pole);
  };
  const aR = arm(shR, p.rh, 1, p.re);
  const lhTarget = p.wpn[3] > 0 ? add(mul(p.lh, 1 - p.wpn[3]), mul(mad(aR.end, wpnDir, p.wpn[2]), p.wpn[3])) : p.lh;
  const shL = glide(shL0, lhTarget, 7);
  const aL = arm(shL, lhTarget, -1, p.le);

  const hiR = at(hip, 0, -1.5, m.hipHalf);
  const hiL = at(hip, 0, -1.5, -m.hipHalf);
  const leg = (h: V3, f: Pose['rf'], side: 1 | -1, swivel: number): { mid: V3; end: V3; foot: Frame } => {
    const ankle: V3 = [f[0], f[1] + m.ankle, f[2]];
    let pole = dirAt(hip, 1, 0.1, 0.3 * side);
    if (swivel) pole = rotAxis(pole, norm(sub(ankle, h)), swivel * DEG * side);
    const s = ik2(h, ankle, m.thigh * sy, m.shin * sy, pole);
    const foot = turn(frame(s.end), f[4], f[3], 0);
    return { ...s, foot };
  };
  const lR = leg(hiR, p.rf, 1, p.rk);
  const lL = leg(hiL, p.lf, -1, p.lk);

  let sk: Skeleton = {
    hip, waist, chest, neck, head,
    shR, elR: aR.mid, haR: aR.end,
    shL, elL: aL.mid, haL: aL.end,
    hiR, knR: lR.mid, anR: lR.end, footR: lR.foot,
    hiL, knL: lL.mid, anL: lL.end, footL: lL.foot,
    wpnDir,
  };

  if (p.spin[0] || p.spin[1] || p.spin[2] || p.root[0] || p.root[1]) {
    const pivot = hip.o;
    const s = turn(root, p.spin[0], p.spin[1], p.spin[2]);
    const off: V3 = [pivot[0] + p.root[0], pivot[1] + p.root[1], pivot[2]];
    const D = (v: V3): V3 => add(add(mul(s.f, v[0]), mul(s.u, v[1])), mul(s.r, v[2]));
    const P = (v: V3): V3 => add(D(sub(v, pivot)), off);
    const F = (f: Frame): Frame => ({ o: P(f.o), f: D(f.f), u: D(f.u), r: D(f.r) });
    sk = {
      hip: F(sk.hip), waist: P(sk.waist), chest: F(sk.chest), neck: P(sk.neck), head: F(sk.head),
      shR: P(sk.shR), elR: P(sk.elR), haR: P(sk.haR), shL: P(sk.shL), elL: P(sk.elL), haL: P(sk.haL),
      hiR: P(sk.hiR), knR: P(sk.knR), anR: P(sk.anR), footR: F(sk.footR),
      hiL: P(sk.hiL), knL: P(sk.knL), anL: P(sk.anL), footL: F(sk.footL),
      wpnDir: D(wpnDir),
    };
    wpnDir = sk.wpnDir;
  }
  return sk;
}

// ---------------------------------------------------------------------------
// Secondary motion: hair, coat tails, sleeves, ribbons
// ---------------------------------------------------------------------------

export interface ChainDef {
  id: string;
  /** Where the chain is pinned and which way it wants to point. */
  anchor: (s: Skeleton) => { o: V3; dir: V3 };
  segs: number;
  /** Segment length in px. */
  len: number;
  /** 0 = limp cloth, 1 = rigid. */
  stiff: number;
  gravity?: number;
  drag?: number;
  /** How strongly pose wind pushes this chain. */
  wind?: number;
  /** Bend applied per segment, degrees in the screen plane. */
  curl?: number;
  /** Keep out of the torso and legs. */
  collide?: boolean;
  /** Extra collision radius. */
  pad?: number;
}

interface Capsule {
  a: V3;
  b: V3;
  r: number;
}

/** Simulates every chain of a model at 60 Hz with follow-the-leader constraints. */
export class ChainSim {
  readonly defs: readonly ChainDef[];
  private readonly state = new Map<string, { p: V3[]; q: V3[] }>();
  private time = 0;

  constructor(defs: readonly ChainDef[]) {
    this.defs = defs;
  }

  reset(s: Skeleton): void {
    this.time = 0;
    for (const d of this.defs) {
      const a = d.anchor(s);
      const p: V3[] = [];
      for (let i = 0; i <= d.segs; i++) p.push(mad(a.o, a.dir, i * d.len));
      this.state.set(d.id, { p, q: p.slice() });
    }
  }

  step(s: Skeleton, wind: readonly [number, number]): void {
    this.time++;
    const caps: Capsule[] = [
      { a: s.hip.o, b: s.chest.o, r: 7.5 },
      { a: s.hiR, b: s.knR, r: 5.6 },
      { a: s.hiL, b: s.knL, r: 5.6 },
      { a: s.knR, b: s.anR, r: 4.4 },
      { a: s.knL, b: s.anL, r: 4.4 },
    ];
    let phase = 0;
    for (const d of this.defs) {
      const st = this.state.get(d.id)!;
      const a = d.anchor(s);
      const drag = d.drag ?? 0.12;
      const g = d.gravity ?? 0.35;
      const w = d.wind ?? 1;
      phase += 1.7;
      const flutter = Math.sin(this.time * 0.21 + phase) * 0.05 * w;
      const next: V3[] = [a.o];
      let dir = a.dir;
      for (let i = 1; i <= d.segs; i++) {
        const p = st.p[i]!;
        const q = st.q[i]!;
        const k = i / d.segs;
        let n: V3 = [
          p[0] + (p[0] - q[0]) * (1 - drag) + (wind[0] * 0.09 + flutter) * w * (0.4 + k * 0.6),
          p[1] + (p[1] - q[1]) * (1 - drag) - g + (wind[1] * 0.09 + flutter * 0.4) * w,
          p[2] + (p[2] - q[2]) * (1 - drag),
        ];
        if (d.curl) dir = rotAxis(dir, [0, 0, 1], d.curl * DEG);
        const rest = mad(next[i - 1]!, dir, d.len);
        const stiff = d.stiff * (1 - k * 0.55);
        n = [lerp(n[0], rest[0], stiff), lerp(n[1], rest[1], stiff), lerp(n[2], rest[2], stiff)];
        if (d.collide) {
          for (const c of caps) n = pushOut(n, c, d.pad ?? 0);
          if (n[1] < 0.5) n = [n[0], 0.5, n[2]];
        }
        const e = sub(n, next[i - 1]!);
        const L = dist(n, next[i - 1]!) || 1;
        const fixed = mad(next[i - 1]!, mul(e, 1 / L), d.len);
        next.push(fixed);
        const seg = norm(sub(fixed, next[i - 1]!));
        dir = d.stiff > 0.5 ? dir : norm([lerp(dir[0], seg[0], 0.5), lerp(dir[1], seg[1], 0.5), lerp(dir[2], seg[2], 0.5)]);
      }
      st.q = st.p;
      st.p = next;
    }
  }

  points(): Map<string, V3[]> {
    const m = new Map<string, V3[]>();
    for (const [k, v] of this.state) m.set(k, v.p.slice());
    return m;
  }
}

function pushOut(p: V3, c: Capsule, pad: number): V3 {
  const ab = sub(c.b, c.a);
  const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - c.a[0]) * ab[0] + (p[1] - c.a[1]) * ab[1] + (p[2] - c.a[2]) * ab[2]) / l2));
  const o = mad(c.a, ab, t);
  const d = sub(p, o);
  const L = Math.hypot(d[0], d[1], d[2]);
  const R = c.r + pad;
  return L >= R || L < 1e-5 ? p : mad(o, d, R / L);
}
