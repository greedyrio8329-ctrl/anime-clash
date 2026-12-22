import type { PackClip } from '../lib/atlas.ts';
import { type BakedFrame, crop } from '../lib/clip.ts';
import { Raster, ellipsoid, tube } from '../lib/raster.ts';
import { type V3, add, cross, mad, mul, norm, sub } from '../lib/vec.ts';
import { F } from './materials.ts';

/** Sumi's ink dragon: a 3D body that swims along a path, rendered frame by frame like the fighters. */
const LEN = 420;

/** Flight path, by distance: up from behind the caster, over the top, then coiling round the target. */
const KNOTS: V3[] = [
  [-430, 10, -40], [-350, 60, -20], [-270, 140, 10], [-180, 205, 40], [-85, 215, 40], [10, 165, 40], [66, 95, 30], [40, 34, 40], [-34, 40, 26],
  [-70, 96, -30], [-24, 142, -34], [48, 128, -20], [66, 74, 34], [14, 44, 44], [-52, 74, 30], [-58, 138, -26], [4, 184, -30], [72, 214, 0], [110, 290, 20], [120, 400, 20], [120, 520, 20],
];
const table: { d: number; p: V3 }[] = [];
{
  let d = 0;
  for (let i = 1; i < KNOTS.length - 2; i++) {
    const [a, b, c, e] = [KNOTS[i - 1]!, KNOTS[i]!, KNOTS[i + 1]!, KNOTS[i + 2]!];
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t;
      const p = [0, 1, 2].map((j) => 0.5 * (2 * b[j]! + (c[j]! - a[j]!) * t + (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - e[j]!) * t2 + (3 * b[j]! - a[j]! - 3 * c[j]! + e[j]!) * t3)) as unknown as V3;
      const last = table[table.length - 1];
      if (last) d += Math.hypot(p[0] - last.p[0], p[1] - last.p[1], p[2] - last.p[2]);
      table.push({ d, p });
    }
  }
}
const at = (d: number): V3 => {
  if (d <= 0) return mad(table[0]!.p, norm(sub(table[1]!.p, table[0]!.p)), d);
  for (let i = 1; i < table.length; i++) {
    const b = table[i]!;
    if (b.d >= d) {
      const a = table[i - 1]!;
      return add(a.p, mul(sub(b.p, a.p), (d - a.d) / Math.max(1e-6, b.d - a.d)));
    }
  }
  return table[table.length - 1]!.p;
};

function frame(r: Raster, head: number, phase: number): void {
  const n = 46;
  const pts: V3[] = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const p = at(head - s * LEN);
    const wob = Math.sin(s * 11 - phase * 1.4) * 7 * Math.min(1, s * 4);
    pts.push([p[0], p[1] + wob, p[2] + Math.cos(s * 9 - phase) * 5]);
  }
  const rad = pts.map((_, i) => {
    const s = i / (n - 1);
    return (5.5 + 8.5 * Math.sin(Math.min(1, s * 3.2 + 0.18) * Math.PI * 0.5)) * Math.pow(1 - s, 0.42) + 0.6;
  });
  // Scales run in rows; the belly is bare paper with ink bars.
  tube(r, { group: 1, mat: (u) => (Math.abs(u - 0.75) < 0.12 ? F.paper : F.ink), shade: (u, v) => (Math.abs(u - 0.75) < 0.12 ? ((v * 60) % 1 < 0.25 ? -2 : 0) : ((v * 64 + Math.abs(((u * 9) % 1) - 0.5)) % 1 < 0.24 ? 2 : 0)) }, pts, rad, rad, { seg: 18, axis: [0, 0, 1], round: true });
  // Mane of ink along the spine.
  for (let i = 1; i < n - 3; i++) {
    const t = norm(sub(pts[i - 1]!, pts[i + 1]!));
    let up = norm(cross(t, [0, 0, 1]));
    if (up[1] < 0 && Math.abs(up[1]) > 0.2) up = mul(up, -1);
    const base = mad(pts[i]!, up, rad[i]! * 0.7);
    const L = (i < 9 ? 17 : 9) * Math.pow(1 - i / n, 0.5) * (0.8 + 0.3 * Math.sin(i * 2.1 + phase * 2));
    const tip = add(base, add(mul(up, L), mul(t, -L * 0.9)));
    tube(r, { group: 2, mat: (_u, v) => (v > 0.7 ? F.cyan : F.ink) }, [mad(base, t, 2), add(base, mul(sub(tip, base), 0.5)), tip], [2.6, 1.9, 0.3], undefined, { seg: 6 });
  }
  // Head.
  const f = norm(sub(at(head + 14), at(head - 12)));
  let u = norm(cross(cross(f, [0, 1, 0]), f));
  if (!Number.isFinite(u[0]) || Math.abs(f[1]) > 0.97) u = [-f[1], f[0], 0];
  const w = norm(cross(f, u));
  const o = mad(pts[0]!, f, 6);
  const H = (x: number, y: number, z: number): V3 => add(o, add(mul(f, x), add(mul(u, y), mul(w, z))));
  const gape = 5 + 3 * Math.sin(phase * 1.7);
  ellipsoid(r, { group: 3, mat: F.ink, bias: 2 }, H(2, 2, 0), mul(f, 15), mul(u, 11), mul(w, 11), 14, 9);
  tube(r, { group: 3, mat: F.ink, bias: 2 }, [H(8, 4, 0), H(20, 4, 0), H(31, 2.5, 0)], [8, 6, 4.4], [9, 6.5, 5], { seg: 12, round: true });
  tube(r, { group: 4, mat: F.ink, bias: 1 }, [H(6, -5, 0), H(16, -7 - gape * 0.5, 0), H(26, -7 - gape, 0)], [4.4, 3.4, 2], [7, 5, 3], { seg: 10, round: true });
  tube(r, { group: 5, mat: F.seal, bias: 0.5 }, [H(8, -2, 0), H(18, -3, 0), H(25, -4 - gape * 0.3, 0)], [3, 2.4, 1], undefined, { seg: 8 });
  for (const s of [-1, 1]) {
    for (const x of [18, 24, 29]) tube(r, { group: 6, mat: F.paper, bias: 3 }, [H(x, 0, s * 4.4), H(x + 0.5, -5.5, s * 4)], [1.5, 0.3], undefined, { seg: 5 });
    tube(r, { group: 7, mat: F.paper, bias: 3 }, [H(-2, 9, s * 6), H(-12, 18, s * 9), H(-26, 22, s * 10), H(-36, 30, s * 11)], [2.6, 2.3, 1.7, 0.4], undefined, { seg: 7 });
    tube(r, { group: 7, mat: F.paper, bias: 3 }, [H(-16, 20, s * 9), H(-14, 28, s * 11)], [1.5, 0.3], undefined, { seg: 6 });
    ellipsoid(r, { group: 8, mat: F.cyan, bias: 5 }, H(9, 7.6, s * 7), mul(f, 3.6), mul(u, 2.2), mul(w, 2.2), 8, 6);
    const c = Math.sin(phase * 1.3 + s) * 6;
    tube(r, { group: 9, mat: F.cyan, bias: 4 }, [H(29, 2, s * 4), H(30, 9 + c, s * 12), H(14, 16 + c, s * 19), H(-8, 13 - c, s * 23), H(-30, 18 + c, s * 25)], [1.4, 1.2, 1, 0.8, 0.3], undefined, { seg: 5 });
  }
}

export function serpentClip(): PackClip {
  const W = 620, H = 400, ax = 400, ay = 370;
  const r = new Raster(W, H, ax, ay, 2, 1);
  const frames: BakedFrame[] = [];
  const n = 30;
  const total = table[table.length - 1]!.d + LEN * 0.7;
  for (let i = 0; i < n; i++) {
    r.clear();
    frame(r, 40 + (total * i) / (n - 1), i * 0.62);
    frames.push({ ticks: 4, sockets: {}, ...crop(r.resolve(), ax, ay) });
  }
  return { id: 'serpent', loop: false, frames };
}
