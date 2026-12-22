import { type Clip, type Key, k } from '../lib/clip.ts';
import { type Pose, type PoseEdit, pose, shift } from '../lib/rig.ts';

/**
 * Motions every fighter needs. They are parameterised by the fighter's own stance and carriage, and
 * rendered on the fighter's own body, so two characters never share a frame.
 */
export interface Style {
  stance: Pose;
  /** Airborne neutral pose. */
  air: Pose;
  /** Guard pose. */
  guard: Pose;
  /** Hand positions while reeling; armed fighters keep hold of the weapon. */
  reel: PoseEdit;
  /** Hand positions when knocked off the feet, in standing coordinates. */
  limp: PoseEdit;
  /** Feet for the lying pose. */
  walk: { len: number; stride: number; lift: number; bob: number; upper?: (phase: number, p: Pose) => Pose };
  run: { len: number; stride: number; lift: number; bob: number; upper: (phase: number, p: Pose) => Pose };
}

type Foot = Pose['rf'];

/** Foot path for a gait: planted while travelling back, arcs through the air coming forward. */
export function gaitFoot(phase: number, stride: number, lift: number, cx: number, z: number, yaw: number, run: boolean): Foot {
  const p = ((phase % 1) + 1) % 1;
  const plant = run ? 0.36 : 0.56;
  if (p < plant) {
    const q = p / plant;
    return [cx + stride * (0.5 - q), 0, z, q > 0.75 ? (q - 0.75) * 110 : 0, yaw];
  }
  const q = (p - plant) / (1 - plant);
  const s = q * q * (3 - 2 * q);
  return [cx + stride * (s - 0.5), lift * Math.sin(Math.PI * Math.min(1, q * 1.05)) ** 0.9, z, (1 - q) * (run ? 62 : 34) - q * 14, yaw];
}

function gait(id: string, base: Pose, g: Style['walk'], dir: 1 | -1, run: boolean, wind: readonly [number, number]): Clip {
  const n = 8;
  const keys: Key[] = [];
  for (let i = 0; i <= n; i++) {
    const ph = (dir * i) / n;
    const bob = Math.cos(ph * Math.PI * 4) * g.bob;
    let p = pose(base, {
      rf: gaitFoot(ph, g.stride, g.lift, run ? -2 : -5, base.rf[2], run ? 16 : base.rf[4] * 0.6, run),
      lf: gaitFoot(ph + 0.5, g.stride, g.lift, run ? -2 : 4, base.lf[2], base.lf[4], run),
      wind,
    });
    p = shift(p, 0, bob);
    if (g.upper) p = g.upper(ph, p);
    keys.push(k((g.len * i) / n, p, 'lin'));
  }
  return { id, len: g.len, loop: true, keys, cuts: Array.from({ length: n }, (_, i) => Math.round((g.len * i) / n)) };
}

const spin = (p: Pose, yaw: number, pitch: number, roll = 0): Pose => pose(p, { spin: [yaw, pitch, roll] });

export function commonClips(st: Style): Clip[] {
  const S = st.stance;
  const A = st.air;
  const G = st.guard;
  const reel = pose(S, st.reel);
  const flat = pose(S, st.limp, { hip: [0, 49, 40, 0, 0], spine: [-4, 6, 0], face: 'hurt' });

  // Knockdown family: the body turns about the pelvis; feet stay on the attacker's side.
  const lying = pose(flat, { root: [-6, -39], spin: [0, -90, 0], rf: [-3, 1, 7, 16, 34], lf: [9, 3, -6, 22, 6], spine: [2, 6, 0], head: [-6, 10, 0] });
  const arch = pose(flat, { root: [-4, -34], spin: [0, -96, 0], rf: [14, 4, 8, 40, 30], lf: [24, 10, -7, 40, 0], spine: [-20, 6, 0], head: [-26, 6, 0] });
  const flung = (pitch: number, curl: number, y = 0): Pose =>
    pose(flat, { root: [0, y], spin: [0, pitch, 0], rf: [10 + curl * 16, 4 + curl * 9, 7, 30, 30], lf: [20 + curl * 15, 9 + curl * 12, -6, 34, 0], spine: [14 * curl - 6, 8, 0], head: [-22, 6, 0], wind: [0, -3] });

  const clips: Clip[] = [
    gait('walkF', S, st.walk, 1, false, [-1.4, 0]),
    gait('walkB', S, st.walk, -1, false, [1.2, 0]),
    gait('run', S, st.run, 1, true, [-5.5, 0.5]),
    {
      id: 'jumpSquat', len: 4, cuts: [0, 2],
      keys: [k(0, shift(pose(S, { spine: [20, S.spine[1], 0] }), 0, -7)), k(4, shift(pose(S, { spine: [26, S.spine[1], 0], sq: [1.06, 0.96] }), -1, -14))],
    },
    {
      id: 'jumpUp', len: 26, cuts: [0, 3, 7, 12, 18],
      keys: [
        k(0, pose(A, { hip: [0, 60, 30, 6, 0], rf: [-9, 6, 6, 62, 30], lf: [3, 9, -5, 58, 10], spine: [2, 10, 0], sq: [0.97, 1.04], wind: [0, -8] })),
        k(7, pose(A, { rf: [-10, 15, 6, 56, 30], lf: [10, 24, -5, 30, 8], wind: [0, -5] })),
        k(18, pose(A, { wind: [0, -1.5] })), k(26, A),
      ],
    },
    {
      id: 'jumpDown', len: 18, cuts: [0, 4, 8, 13],
      keys: [k(0, A), k(8, pose(A, { rf: [-10, 6, 6, 30, 30], lf: [10, 11, -5, 22, 8], wind: [0, 7] })), k(18, pose(A, { hip: [0, 54, 32, 4, 0], rf: [-9, 1, 6, 22, 30], lf: [9, 5, -5, 18, 8], wind: [0, 9] }))],
    },
    { id: 'land', len: 9, cuts: [0, 3, 6], keys: [k(0, shift(pose(S, { spine: [26, S.spine[1], 0], sq: [1.05, 0.96], wind: [0, 4] }), 0, -14)), k(9, S)] },
    {
      id: 'sidestep', len: 18, cuts: [0, 2, 4, 6, 8, 11, 14],
      keys: [
        k(0, S), k(2, shift(pose(S, { spine: [26, 20, 0] }), 0, -11), 'out'),
        k(9, spin(shift(pose(S, { spine: [22, 10, 8] }), 0, -13), 230, 0), 'lin'), k(14, spin(shift(S, 0, -6), 345, 0), 'out'), k(18, spin(S, 360, 0)),
      ],
    },
    { id: 'guard', len: 8, cuts: [0, 2, 5], keys: [k(0, shift(S, -1, -2)), k(3, G, 'snap'), k(8, shift(G, 0, -0.6))] },
    { id: 'guardHit', len: 14, cuts: [0, 2, 5, 9], keys: [k(0, pose(shift(G, -5, -2), { spine: [G.spine[0] - 10, G.spine[1], 0], head: [6, 0, 0], face: 'grit' })), k(4, pose(shift(G, -4, -1), { spine: [G.spine[0] - 6, G.spine[1], 0], face: 'grit' })), k(14, G)] },
    {
      id: 'hurtHigh', len: 20, cuts: [0, 2, 5, 9, 14],
      keys: [
        k(0, pose(reel, { hip: [-4, 47, 44, -6, 0], spine: [-14, 10, -4], head: [-34, 12, 8], face: 'hurt' })),
        k(3, pose(reel, { hip: [-7, 46, 46, -8, 0], spine: [-20, 6, -6], head: [-40, 16, 10], face: 'hurt' }), 'out'),
        k(11, pose(reel, { hip: [-5, 45, 42, 0, 0], spine: [2, 10, 0], head: [-6, 6, 0], face: 'hurt' })), k(20, S),
      ],
    },
    {
      id: 'hurtLow', len: 22, cuts: [0, 2, 5, 10, 16],
      keys: [
        k(0, pose(reel, { hip: [-7, 45, 34, 12, 0], spine: [36, 6, 0], head: [10, 0, 0], face: 'hurt' })),
        k(3, pose(reel, { hip: [-10, 42, 32, 14, 0], spine: [46, 4, 0], head: [16, 0, 0], face: 'hurt' }), 'out'),
        k(13, pose(reel, { hip: [-6, 43, 36, 8, 0], spine: [28, 10, 0], head: [2, 0, 0], face: 'grit' })), k(22, S),
      ],
    },
    {
      id: 'hurtHeavy', len: 30, cuts: [0, 2, 5, 9, 14, 20, 25],
      keys: [
        k(0, pose(reel, { hip: [-6, 48, 52, -10, 0], spine: [-24, 0, -8], head: [-42, 18, 12], face: 'hurt', sq: [0.98, 1.02] })),
        k(4, pose(reel, { hip: [-14, 47, 58, -14, 0], spine: [-32, -6, -10], head: [-46, 20, 14], lf: [8, 15, -5, -20, 10], face: 'hurt' }), 'out'),
        k(14, pose(reel, { hip: [-14, 41, 46, 4, 0], spine: [12, 6, 0], head: [4, 4, 0], rf: [-28, 0, 7, 0, 46], face: 'grit' })), k(30, S),
      ],
    },
    {
      id: 'hurtLoop', len: 18, loop: true, cuts: [0, 2, 5, 7, 9, 11, 14, 16],
      keys: [
        k(0, pose(reel, { hip: [-6, 47, 50, -8, 0], spine: [-24, 2, -8], head: [-40, 16, 12], face: 'hurt' })), k(5, pose(reel, { hip: [-5, 45, 40, 0, 0], spine: [4, 8, 4], head: [-14, 4, -6], face: 'hurt' })),
        k(9, pose(reel, { hip: [-8, 44, 34, 10, 0], spine: [32, 10, 6], head: [2, -6, -8], face: 'hurt' }), 'snap'), k(14, pose(reel, { hip: [-6, 46, 44, 0, 0], spine: [2, 8, 0], head: [-18, 8, 4], face: 'hurt' })),
        k(18, pose(reel, { hip: [-6, 47, 50, -8, 0], spine: [-24, 2, -8], head: [-40, 16, 12], face: 'hurt' }), 'snap'),
      ],
    },
    { id: 'launched', len: 40, cuts: [0, 3, 7, 12, 18, 26], keys: [k(0, flung(-34, 0.2)), k(7, flung(-62, 0.7), 'out'), k(18, flung(-84, 0.9), 'out'), k(40, flung(-98, 0.6))] },
    { id: 'falling', len: 24, cuts: [0, 5, 10, 16], keys: [k(0, pose(flung(-98, 0.6), { wind: [0, 6] })), k(24, pose(flung(-128, 0.95), { wind: [0, 9] }))] },
    {
      id: 'tumble', len: 24, loop: true, cuts: [0, 3, 6, 9, 12, 15, 18, 21],
      keys: Array.from({ length: 9 }, (_, i) => k(i * 3, pose(flung(-40 - i * 45, 0.8 + 0.2 * Math.sin(i * 1.6)), { wind: [2, 0] }), 'lin')),
    },
    { id: 'bounce', len: 14, cuts: [0, 3, 7], keys: [k(0, pose(arch, { root: [-4, -37], sq: [1.05, 0.95] })), k(5, arch, 'out'), k(14, pose(arch, { root: [-6, -37], spin: [0, -92, 0] }))] },
    { id: 'down', len: 14, cuts: [0, 4, 8], keys: [k(0, pose(lying, { root: [-6, -38], spine: [-10, 6, 0], rf: [2, 8, 7, 24, 34], lf: [14, 12, -6, 30, 6] })), k(6, lying, 'in'), k(14, pose(lying, { face: 'closed' }))] },
    {
      id: 'getup', len: 20, cuts: [0, 4, 7, 10, 13, 17],
      keys: [
        k(0, lying), k(6, pose(flat, { root: [-4, -30], spin: [0, -52, 0], rf: [22, 22, 7, 0, 30], lf: [30, 20, -6, 0, 6], spine: [34, 6, 0], head: [20, 4, 0], face: 'grit' }), 'out'),
        k(12, pose(shift(S, -2, -20), { spin: [0, 0, 0], spine: [38, 10, 0], rf: [-14, 0, 7, 20, 40], face: 'grit' }), 'out'), k(20, S),
      ],
    },
    {
      id: 'tech', len: 18, cuts: [0, 2, 4, 6, 8, 11, 14],
      keys: [
        k(0, pose(flung(-100, 0.9), { root: [0, -22] })), k(8, pose(flat, { root: [-4, 8], spin: [0, -300, 0], rf: [10, 26, 7, 30, 20], lf: [16, 30, -6, 30, 6], spine: [30, 8, 0], face: 'grit' }), 'lin'),
        k(12, pose(shift(S, 0, -16), { spin: [0, -360, 0], spine: [32, 12, 0] }), 'out'), k(18, pose(S, { spin: [0, -360, 0] })),
      ],
    },
    {
      id: 'guardBreak', len: 72, cuts: [0, 2, 5, 9, 15, 23, 32, 41, 50, 58, 65],
      keys: [
        k(0, pose(reel, { hip: [-6, 48, 54, -12, 0], spine: [-28, 0, 0], head: [-40, 14, 0], face: 'hurt' })), k(5, pose(reel, { hip: [-13, 46, 56, -14, 0], spine: [-34, -4, -8], head: [-40, 20, 10], lf: [10, 11, -5, -14, 10], face: 'hurt' }), 'out'),
        k(15, pose(reel, { hip: [-9, 41, 42, 6, 0], spine: [26, 6, 8], head: [22, 6, 12], face: 'closed' })), k(32, pose(reel, { hip: [-4, 41, 40, 6, 0], spine: [22, 10, -9], head: [24, 0, -14], face: 'closed' })),
        k(50, pose(reel, { hip: [-9, 42, 42, 6, 0], spine: [24, 6, 8], head: [22, 6, 12], face: 'closed' })), k(62, pose(shift(S, -2, -4), { spine: [20, 12, 0], head: [6, 0, 0], face: 'grit' })), k(72, S),
      ],
    },
    {
      id: 'grabbed', len: 40, cuts: [0, 3, 8, 16, 26],
      keys: [k(0, pose(reel, { hip: [-2, 49, 44, -4, 0], spine: [-10, 8, 0], head: [-18, 10, 0], face: 'grit' })), k(8, pose(reel, { hip: [0, 51, 48, -8, 0], spine: [-16, 6, -4], head: [-24, 12, 6], rf: [-9, 3, 6, 40, 36], lf: [8, 5, -5, 40, 8], face: 'hurt' })), k(26, pose(reel, { hip: [0, 52, 46, -6, 0], spine: [-12, 8, 4], head: [-20, 8, -4], rf: [-7, 5, 6, 44, 36], lf: [9, 3, -5, 40, 8], face: 'hurt' })), k(40, pose(reel, { hip: [0, 51, 48, -8, 0], spine: [-16, 6, -4], head: [-24, 12, 6], face: 'hurt' }))],
    },
  ];
  return clips;
}
