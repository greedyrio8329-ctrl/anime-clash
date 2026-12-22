import { moves } from '../../../src/characters/ondine/moves.ts';
import { type Clip, type Key, flame, k } from '../lib/clip.ts';
import { type Pose, type PoseEdit, pose, shift } from '../lib/rig.ts';
import { commonClips } from './common.clips.ts';
import { M } from './ondine.model.ts';

/** Ondine's stance: upright and narrow, boathook held low in the right hand. */
const S: Pose = {
  root: [0, 0], spin: [0, 0, 0], hip: [-1, 49, 38, 4, 0], spine: [6, 10, 0], head: [-8, 4, 0],
  rh: [8, 74, 14], lh: [18, 78, -4], re: 12, le: 4, rf: [-14, 0, 6, 0, 42], lf: [12, 0, -5, 0, 12], rk: 0, lk: 0,
  wpn: [0, 0, 0, 0], wind: [0, 0], sq: [1, 1], face: 'fight',
};
/** Airborne neutral. */
const A: Pose = pose(S, { hip: [0, 53, 36, 4, 0], spine: [8, 10, 0], rh: [4, 78, 16], lh: [18, 84, -8], rf: [-10, 14, 6, 44, 30], lf: [10, 22, -5, 24, 10] });
const e = (...x: PoseEdit[]): Pose => pose(S, ...x);
const a = (...x: PoseEdit[]): Pose => pose(A, ...x);
const sea = flame(M.foam, M.sea, M.glow);

/** Attack clip whose length always equals its move's frame data. */
const atk = (id: string, keys: Key[], cuts: number[], smears: Clip['smears'] = []): Clip => ({ id, len: moves[id]!.total, keys, cuts, smears });

const guard: Pose = e({ hip: [-2, 46, 42, 4, 0], spine: [12, 6, 0], head: [2, 0, 0], rh: [16, 80, 10], lh: [14, 84, 3], re: -26, le: 28, face: 'grit' });

/** Low, leaning slide: spray trails from the back foot. */
const slide = (lean: number): Pose => e({ hip: [4, 40, 26, 14, 0], spine: [30 + lean, 8, 0], head: [-26, 4, 0], rh: [-14, 58, 16], lh: [-4, 64, -12], rf: [-30, 2, 6, 52, 20], lf: [18, 0, -5, 0, 8], wind: [-8, 0], face: 'grit' });

/** Hook thrown back, to hold the rope taut. */
const haul: Pose = e({ hip: [-4, 47, 36, 2, 0], spine: [-8, 10, 0], head: [-8, 2, 0], rh: [-12, 72, 16], lh: [-14, 70, -8], re: 22, le: 10, face: 'grit' });

const own: Clip[] = [
  {
    id: 'idle', len: 64, loop: true, cuts: [0, 8, 16, 24, 32, 40, 48, 56],
    keys: [k(0, S), k(16, shift(e({ head: [-9, 4, 0] }), 0.5, -1.2)), k(32, shift(e({ rh: [8.5, 74.8, 14], lh: [18.5, 78.8, -4], head: [-10, 4, 1] }), 0.3, -2)), k(48, shift(e({ head: [-11, 4, 0] }), -0.2, -0.6)), k(64, S)],
  },
  {
    id: 'dash', len: 16, cuts: [0, 2, 4, 6, 9, 12, 15],
    keys: [
      k(0, shift(e({ spine: [24, 12, 0] }), 0, -6)), k(3, slide(0), 'snap'),
      k(9, slide(4)), k(16, S),
    ],
  },
  {
    id: 'backdash', len: 18, cuts: [0, 3, 6, 10, 14],
    keys: [k(0, shift(e({ spine: [-6, 10, 0] }), 0, -3)), k(4, haul, 'snap'), k(12, e({ hip: [-4, 49, 36, 0, 0], spine: [-4, 10, 0], rh: [-6, 72, 16], lh: [-8, 70, -8] })), k(18, S)],
  },
  {
    id: 'parry', len: 14, cuts: [0, 2, 5, 9, 14],
    keys: [k(0, S), k(3, e({ rh: [30, 84, 14], lh: [30, 84, -4], spine: [10, 8, 0], face: 'grit' }), 'snap'), k(9, e({ rh: [34, 86, 14], lh: [32, 86, -4], face: 'grit' })), k(14, S)],
  },
  {
    id: 'clash', len: 16, cuts: [0, 2, 5, 9, 16],
    keys: [k(0, e({ rh: [40, 84, 14], spine: [10, 6, 0], face: 'shout' }), 'snap'), k(4, e({ rh: [-6, 80, 12], spine: [-8, 6, 0], face: 'shout' })), k(10, e({ rh: [12, 78, 14], face: 'grit' })), k(16, S)],
  },
  {
    id: 'chase', len: 24, cuts: [0, 3, 6, 9, 12, 16, 20],
    keys: [k(0, S), k(6, e({ hip: [4, 46, 38, 8, 0], spine: [18, 10, 0], rh: [30, 74, 14], lh: [18, 76, -4], face: 'grit' })), k(12, e({ hip: [2, 47, 38, 6, 0], rh: [24, 78, 12], rf: [-18, 0, 6, 0, 30], lf: [18, 0, -5, 0, 10] })), k(24, S)],
  },
  {
    id: 'intro', len: 60, cuts: [0, 8, 18, 30, 44, 54],
    keys: [k(0, shift(S, 0, -3)), k(18, e({ rh: [30, 110, 16], lh: [12, 76, -4], spine: [-6, 8, 0], face: 'calm' }), 'io'), k(34, e({ rh: [34, 120, 16], lh: [12, 76, -4], spine: [-6, 8, 0], face: 'smile' })), k(60, S)],
  },
  {
    id: 'win', len: 70, loop: true, cuts: [0, 10, 20, 30, 40, 50, 60],
    keys: [k(0, e({ rh: [30, 118, 16], spine: [-6, 8, 0], face: 'smile' })), k(35, e({ rh: [36, 124, 16], spine: [-4, 8, 0], face: 'smile' })), k(70, e({ rh: [30, 118, 16], spine: [-6, 8, 0], face: 'smile' }))],
  },
  {
    id: 'flash', len: 42, cuts: [0, 4, 10, 20, 30, 38],
    keys: [k(0, S), k(8, e({ rh: [-14, 110, 16], lh: [-14, 110, -10], spine: [-10, 12, 0], face: 'shout' }), 'snap'), k(30, e({ rh: [-20, 118, 18], lh: [-18, 118, -10], spine: [-12, 12, 0], face: 'shout' })), k(42, S)],
  },
];

/** The fighter's moves. Each keeps the frame data of its move: anticipation, the strike held, and recovery. */
const attacks: Clip[] = [
  atk('L1', [k(0, e({ rh: [-8, 70, 14], lh: [22, 74, -6] })), k(4, e({ spine: [12, 14, 0], rh: [46, 86, 14], lh: [12, 72, -6], re: 4, face: 'grit' }), 'snap'), k(9, e({ spine: [12, 14, 0], rh: [48, 86, 14], lh: [12, 72, -6], re: 4, face: 'grit' })), k(15, S)], [0, 2, 4, 6, 9, 12]),
  atk('L2', [k(0, e({ lh: [-6, 80, -4], rh: [10, 70, 12] })), k(5, e({ lh: [44, 84, -4], spine: [14, -8, 0], rh: [12, 72, 12], face: 'grit' }), 'snap'), k(12, e({ lh: [46, 84, -4], spine: [14, -8, 0], rh: [12, 72, 12], face: 'grit' })), k(18, S)], [0, 2, 5, 8, 12, 15]),
  atk('H', [
    k(0, e({ rh: [-30, 108, 10], lh: [14, 82, -4], spine: [-10, 8, 0] })),
    k(10, e({ rh: [-10, 120, 12], spine: [-6, 8, 0] })),
    k(15, e({ rh: [48, 60, 16], lh: [24, 62, -6], spine: [22, 6, 0], face: 'shout' }), 'snap'),
    k(24, e({ rh: [42, 62, 16], lh: [24, 62, -6], spine: [20, 6, 0], face: 'grit' })),
    k(40, S),
  ], [0, 4, 10, 15, 22, 28, 34]),
  atk('AL', [k(0, a({ rf: [26, 24, 6, 30, 20] })), k(4, a({ rf: [54, 30, 6, 40, 20], spine: [14, 8, 0], face: 'grit' }), 'snap'), k(10, a({ rf: [46, 28, 6, 38, 20], face: 'grit' })), k(20, A)], [0, 2, 4, 7, 11, 16]),
  atk('AH', [k(0, a({ rh: [4, 112, 16], spine: [-12, 8, 0] })), k(9, a({ rh: [18, 22, 14], spine: [34, 6, 0], face: 'shout' }), 'snap'), k(20, a({ rh: [16, 24, 14], spine: [30, 6, 0], face: 'grit' })), k(32, A)], [0, 3, 9, 14, 20, 26]),
  atk('TH', [k(0, e({ rh: [-10, 70, 12], lh: [-12, 70, -6] }), 'in'), k(6, e({ rh: [30, 70, 10], lh: [30, 70, -6], spine: [-6, 8, 0], face: 'grit' })), k(16, haul), k(26, haul), k(34, S)], [0, 3, 6, 12, 18, 26]),
  atk('SB', [
    k(0, e({ rh: [-16, 98, 12], lh: [12, 76, -4], spine: [-8, 8, 0] })),
    k(10, e({ rh: [72, 84, 14], lh: [22, 78, -6], spine: [18, 8, 0], face: 'grit' }), 'snap'),
    k(16, e({ rh: [56, 82, 14], lh: [22, 78, -6], spine: [14, 8, 0], face: 'grit' })),
    k(30, haul),
    k(44, S),
  ], [0, 4, 10, 16, 24, 32, 40], [{ kind: 'limb', a: 'hook', from: 10, to: 16, trail: 6, width: 3, paint: sea }]),
  atk('SF', [
    k(0, e({ rh: [-18, 78, 12], spine: [-6, 8, 0] })),
    k(8, e({ rh: [-8, 110, 12], spine: [-8, 8, 0] })),
    k(10, e({ rh: [78, 96, 14], lh: [24, 74, -6], spine: [16, 8, 0], face: 'grit' }), 'snap'),
    k(20, e({ rh: [84, 98, 14], lh: [24, 74, -6], spine: [14, 8, 0], face: 'grit' })),
    k(46, S),
  ], [0, 3, 8, 10, 14, 20, 30, 40], [{ kind: 'limb', a: 'hook', from: 10, to: 18, trail: 6, width: 3, paint: sea }]),
  atk('UL', [
    k(0, e({ rh: [-22, 120, 14], lh: [-20, 120, -4], spine: [-14, 8, 0], face: 'grit' })),
    k(6, e({ rh: [-6, 122, 14], lh: [-4, 122, -4], spine: [-12, 8, 0], face: 'grit' })),
    k(16, e({ rh: [72, 60, 14], lh: [72, 60, -6], spine: [20, 6, 0], face: 'shout' }), 'snap'),
    k(24, e({ rh: [70, 62, 14], lh: [70, 62, -6], spine: [20, 6, 0], face: 'shout' })),
    k(34, e({ rh: [40, 130, 16], lh: [40, 130, -4], spine: [-10, 8, 0], face: 'shout' })),
    k(44, e({ rh: [46, 40, 16], lh: [46, 40, -4], spine: [30, 6, 0], face: 'grit' }), 'snap'),
    k(72, S),
  ], [0, 4, 10, 16, 24, 34, 44, 52, 62], [{ kind: 'blade', a: 'hook', b: 'handL', from: 16, to: 30, trail: 8, width: 4, paint: sea }]),
];

export const ondineClips: Clip[] = [
  ...commonClips({
    stance: S, air: A, guard,
    reel: { rh: [-8, 70, 20], lh: [20, 66, -12] },
    limp: { rh: [20, 84, 20], lh: [26, 90, -16] },
    walk: { len: 36, stride: 22, lift: 4, bob: 1 },
    run: {
      len: 26, stride: 44, lift: 13, bob: 2,
      upper: (ph, p) => {
        const w = Math.sin(ph * Math.PI * 2);
        return pose(p, { hip: [2, p.hip[1] - 2, 18 - w * 9, 10, 0], spine: [22, 6 + w * 16, 0], head: [-24, 8 - w * 10, 0], rh: [8 - w * 18, 62 + Math.max(0, -w) * 10, 13], lh: [10 + w * 18, 62 + Math.max(0, w) * 10, -10], re: 0, face: 'grit' });
      },
    },
  }),
  ...own,
  ...attacks,
  atk('SU', [k(0, e({ rh: [-16, 90, 12], spine: [-8, 8, 0] })), k(5, e({ rh: [-6, 80, 12], spine: [14, 8, 0] })), k(9, e({ rh: [66, 80, 14], lh: [22, 78, -6], spine: [22, 8, 0], face: 'shout' }), 'snap'), k(20, e({ rh: [60, 82, 14], spine: [18, 8, 0], face: 'grit' })), k(40, S)], [0, 4, 8, 12, 18, 26, 34]),
];
