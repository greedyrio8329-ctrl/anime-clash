import { moves } from '../../../src/characters/oren/moves.ts';
import { type Clip, type Key, flame, k } from '../lib/clip.ts';
import { type Pose, type PoseEdit, pose, shift } from '../lib/rig.ts';
import { commonClips } from './common.clips.ts';
import { M } from './oren.model.ts';

/** Oren's stance: low and wide, weight down, hammer held high at the right shoulder. */
const S: Pose = {
  root: [0, 0], spin: [0, 0, 0], hip: [-1, 44, 42, 4, 0], spine: [10, 12, 0], head: [-10, 4, 0],
  rh: [12, 66, 16], lh: [24, 70, -4], re: 14, le: 6, rf: [-18, 0, 8, 0, 36], lf: [16, 0, -6, 0, 10], rk: 0, lk: 0,
  wpn: [0, 0, 0, 0], wind: [0, 0], sq: [1, 1], face: 'fight',
};
/** Airborne neutral. */
const A: Pose = pose(S, { hip: [0, 48, 40, 4, 0], spine: [8, 12, 0], rh: [6, 70, 18], lh: [22, 76, -6], rf: [-12, 14, 8, 44, 30], lf: [12, 20, -6, 24, 10] });
const e = (...x: PoseEdit[]): Pose => pose(S, ...x);
const a = (...x: PoseEdit[]): Pose => pose(A, ...x);
const dust = flame(M.glint, M.dust, M.stone);

/** Attack clip whose length always equals its move's frame data. */
const atk = (id: string, keys: Key[], cuts: number[], smears: Clip['smears'] = []): Clip => ({ id, len: moves[id]!.total, keys, cuts, smears });

const guard: Pose = e({ hip: [-2, 42, 44, 4, 0], spine: [14, 6, 0], head: [2, 0, 0], rh: [18, 80, 10], lh: [16, 84, 3], re: -24, le: 28, face: 'grit' });

/** Heavy shuffle: each step kicks dust up. */
const shuffle = (lean: number): Pose => e({ hip: [4, 40, 40, 10, 0], spine: [24 + lean, 10, 0], head: [-20, 4, 0], rh: [-6, 58, 18], lh: [-2, 60, -6], rf: [-26, 0, 8, 46, 24], lf: [16, 0, -6, 0, 10], wind: [-6, 0], face: 'grit' });

/** Hammer and hands pulled back, weight over the heels. */
const brace: Pose = e({ hip: [-4, 43, 42, 0, 0], spine: [-6, 10, 0], head: [-8, 2, 0], rh: [-10, 62, 18], lh: [-8, 60, -8], re: 22, le: 10, face: 'grit' });

const own: Clip[] = [
  {
    id: 'idle', len: 72, loop: true, cuts: [0, 9, 18, 27, 36, 45, 54, 63],
    keys: [k(0, S), k(18, shift(e({ head: [-8, 4, 0] }), 0.4, -1.4)), k(36, shift(e({ rh: [12.4, 66.8, 16], lh: [24.4, 70.6, -4], head: [-9, 4, 1] }), 0.2, -2.2)), k(54, shift(e({ head: [-11, 4, 0] }), -0.2, -0.6)), k(72, S)],
  },
  {
    id: 'dash', len: 20, cuts: [0, 3, 6, 9, 12, 16, 19],
    keys: [k(0, shift(e({ spine: [22, 12, 0] }), 0, -5)), k(4, shuffle(0), 'snap'), k(12, shuffle(4)), k(20, S)],
  },
  {
    id: 'backdash', len: 22, cuts: [0, 4, 8, 13, 18],
    keys: [k(0, shift(e({ spine: [-6, 10, 0] }), 0, -3)), k(5, brace, 'snap'), k(16, e({ hip: [-4, 44, 40, 0, 0], spine: [-4, 10, 0], rh: [-6, 62, 18], lh: [-8, 60, -8] })), k(22, S)],
  },
  {
    id: 'parry', len: 16, cuts: [0, 2, 6, 10, 16],
    keys: [k(0, S), k(3, e({ rh: [34, 80, 16], lh: [34, 80, -4], spine: [12, 8, 0], face: 'grit' }), 'snap'), k(10, e({ rh: [38, 82, 16], lh: [36, 82, -4], face: 'grit' })), k(16, S)],
  },
  {
    id: 'clash', len: 18, cuts: [0, 3, 6, 11, 18],
    keys: [k(0, e({ rh: [44, 80, 16], spine: [12, 6, 0], face: 'shout' }), 'snap'), k(5, e({ rh: [-4, 78, 14], spine: [-8, 6, 0], face: 'shout' })), k(11, e({ rh: [14, 74, 16], face: 'grit' })), k(18, S)],
  },
  {
    id: 'chase', len: 26, cuts: [0, 4, 8, 12, 16, 20, 24],
    keys: [k(0, S), k(7, e({ hip: [4, 42, 42, 8, 0], spine: [20, 10, 0], rh: [30, 70, 16], lh: [18, 72, -4], face: 'grit' })), k(14, e({ hip: [2, 43, 42, 6, 0], rh: [26, 74, 14], rf: [-20, 0, 8, 0, 30], lf: [18, 0, -6, 0, 10] })), k(26, S)],
  },
  {
    id: 'intro', len: 64, cuts: [0, 9, 20, 34, 48, 58],
    keys: [k(0, shift(S, 0, -3)), k(20, e({ rh: [30, 116, 16], lh: [12, 74, -4], spine: [-6, 8, 0], face: 'calm' })), k(36, e({ rh: [40, 40, 16], lh: [14, 74, -4], spine: [30, 6, 0], face: 'shout' }), 'snap'), k(64, S)],
  },
  {
    id: 'win', len: 74, loop: true, cuts: [0, 10, 20, 30, 40, 50, 60, 68],
    keys: [k(0, e({ rh: [-6, 118, 16], spine: [-6, 8, 0], face: 'smile' })), k(37, e({ rh: [-4, 124, 16], spine: [-4, 8, 0], face: 'smile' })), k(74, e({ rh: [-6, 118, 16], spine: [-6, 8, 0], face: 'smile' }))],
  },
  {
    id: 'flash', len: 44, cuts: [0, 4, 10, 20, 32, 40],
    keys: [k(0, S), k(8, e({ rh: [-14, 110, 16], lh: [-14, 110, -10], spine: [-10, 12, 0], face: 'shout' }), 'snap'), k(32, e({ rh: [-18, 116, 18], lh: [-18, 116, -10], spine: [-12, 12, 0], face: 'shout' })), k(44, S)],
  },
];

const attacks: Clip[] = [
  atk('L1', [k(0, e({ rh: [-10, 64, 14] })), k(5, e({ rh: [46, 80, 14], spine: [16, 12, 0], face: 'grit' }), 'snap'), k(10, e({ rh: [48, 80, 14], spine: [16, 12, 0], face: 'grit' })), k(16, S)], [0, 2, 5, 8, 11, 14], [{ kind: 'limb', a: 'hammer', from: 5, to: 10, trail: 5, width: 3, paint: dust }]),
  atk('L2', [k(0, e({ lh: [-6, 72, -4], rh: [12, 66, 12] })), k(5, e({ lh: [44, 80, -4], spine: [16, -6, 0], face: 'grit' }), 'snap'), k(12, e({ lh: [46, 80, -4], spine: [16, -6, 0], face: 'grit' })), k(18, S)], [0, 2, 5, 8, 12, 15]),
  atk('H', [
    k(0, e({ rh: [-20, 102, 12], lh: [14, 70, -4] })),
    k(10, e({ rh: [-6, 116, 12] })),
    k(14, e({ rh: [44, 46, 16], spine: [24, 6, 0], face: 'shout' }), 'snap'),
    k(20, e({ rh: [10, 88, 14], lh: [-6, 96, -4], spine: [10, 4, 0] })),
    k(24, e({ lh: [46, 52, -6], rh: [22, 64, 14], spine: [26, 4, 0], face: 'shout' }), 'snap'),
    k(36, e({ lh: [40, 54, -6], rh: [20, 62, 14], spine: [22, 4, 0], face: 'grit' })),
    k(48, S),
  ], [0, 4, 10, 14, 20, 24, 30, 38, 44], [{ kind: 'limb', a: 'hammer', from: 12, to: 18, trail: 6, width: 4, paint: dust }]),
  atk('AL', [k(0, a({ rf: [24, 26, 8, 28, 20] })), k(5, a({ rf: [52, 22, 8, 36, 20], spine: [16, 8, 0], face: 'grit' }), 'snap'), k(12, a({ rf: [44, 24, 8, 34, 20] })), k(22, A)], [0, 2, 5, 8, 12, 17]),
  atk('AH', [k(0, a({ rh: [-2, 116, 14], spine: [-12, 8, 0] })), k(11, a({ rh: [16, 24, 16], spine: [38, 6, 0], face: 'shout' }), 'snap'), k(24, a({ rh: [14, 26, 16], spine: [34, 6, 0] })), k(36, A)], [0, 3, 8, 11, 18, 26]),
  atk('TH', [
    k(0, e({ rh: [-10, 70, 18], lh: [-10, 70, -8] }), 'in'),
    k(12, e({ rh: [34, 64, 22], lh: [36, 64, -10], spine: [-4, 8, 0] })),
    k(22, e({ rh: [32, 58, 24], lh: [30, 58, -10], spine: [22, 8, 0], face: 'grit' }), 'snap'),
    k(32, e({ rh: [32, 58, 24], lh: [30, 58, -10], spine: [22, 8, 0], face: 'grit' })),
    k(42, S),
  ], [0, 4, 9, 14, 20, 26, 34]),
  atk('BS', [
    k(0, S),
    k(8, e({ hip: [-2, 40, 44, 4, 0], spine: [12, 10, 0], rh: [16, 60, 16], lh: [18, 62, -4], rf: [-22, 0, 10, 0, 36], lf: [20, 0, -6, 0, 10], face: 'grit' }), 'snap'),
    k(40, e({ hip: [-2, 40, 44, 4, 0], spine: [12, 10, 0], rh: [16, 60, 16], lh: [18, 62, -4], rf: [-22, 0, 10, 0, 36], lf: [20, 0, -6, 0, 10], face: 'grit' })),
    k(56, S),
  ], [0, 6, 14, 24, 36, 46]),
  atk('FS', [
    k(0, e({ rh: [-14, 100, 12] })),
    k(9, e({ rh: [60, 6, 16], spine: [32, 6, 0], face: 'shout' }), 'snap'),
    k(20, e({ rh: [52, 10, 16], spine: [26, 6, 0], face: 'grit' })),
    k(40, e({ rh: [30, 50, 14] })),
    k(60, S),
  ], [0, 4, 9, 13, 20, 30, 40, 52], [{ kind: 'limb', a: 'hammer', from: 9, to: 18, trail: 6, width: 4, paint: dust }]),
  atk('UL', [
    k(0, e({ rh: [-16, 120, 16], lh: [-16, 120, -6], spine: [-10, 8, 0] })),
    k(12, e({ rh: [-14, 122, 16], lh: [-14, 122, -6], spine: [-10, 8, 0] })),
    k(18, e({ rh: [46, 24, 18], lh: [46, 24, -8], spine: [32, 6, 0], face: 'shout' }), 'snap'),
    k(30, e({ rh: [46, 26, 18], lh: [46, 26, -8], spine: [30, 6, 0] })),
    k(60, e({ rh: [36, 40, 18], lh: [36, 40, -8], spine: [22, 6, 0], face: 'grit' })),
    k(74, e({ rh: [40, 118, 16], lh: [40, 118, -6], spine: [-6, 8, 0] })),
    k(84, S),
  ], [0, 6, 12, 18, 26, 40, 56, 70, 78], [{ kind: 'blade', a: 'handR', b: 'handL', from: 18, to: 34, trail: 8, width: 5, paint: dust }]),
];

export const orenClips: Clip[] = [
  ...commonClips({
    stance: S, air: A, guard,
    reel: { rh: [-6, 66, 20], lh: [22, 62, -12] },
    limp: { rh: [22, 80, 22], lh: [26, 84, -14] },
    walk: { len: 46, stride: 24, lift: 3, bob: 2 },
    run: {
      len: 32, stride: 40, lift: 10, bob: 3,
      upper: (ph, p) => {
        const w = Math.sin(ph * Math.PI * 2);
        return pose(p, { hip: [2, p.hip[1] - 2, 14 - w * 8, 10, 0], spine: [24, 6 + w * 12, 0], head: [-22, 8 - w * 8, 0], rh: [10 - w * 16, 58 + Math.max(0, -w) * 8, 16], lh: [14 + w * 16, 58 + Math.max(0, w) * 8, -8], re: 0, face: 'grit' });
      },
    },
  }),
  ...own,
  ...attacks,
  atk('SU', [k(0, e({ rh: [-6, 110, 16], spine: [-10, 8, 0] })), k(8, e({ rh: [10, 116, 16], spine: [-8, 8, 0] })), k(12, e({ rh: [40, 26, 18], lh: [40, 26, -8], spine: [34, 6, 0], face: 'shout' }), 'snap'), k(26, e({ rh: [40, 30, 18], lh: [40, 30, -8], spine: [30, 6, 0], face: 'grit' })), k(46, S)], [0, 6, 12, 18, 26, 36]),
];
