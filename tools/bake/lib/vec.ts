/** Minimal 3D math for the offline sprite baker. Right-handed: +X forward, +Y up, +Z toward the camera. */
export type V3 = readonly [number, number, number];

export const DEG = Math.PI / 180;
export const v3 = (x: number, y: number, z = 0): V3 => [x, y, z];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: V3, b: V3): number => len(sub(a, b));
export const norm = (a: V3): V3 => {
  const l = len(a);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};
export const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Rotate `v` around unit `axis` by `rad` (Rodrigues). */
export function rotAxis(v: V3, axis: V3, rad: number): V3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const k = dot(axis, v) * (1 - c);
  const x = cross(axis, v);
  return [
    v[0] * c + x[0] * s + axis[0] * k,
    v[1] * c + x[1] * s + axis[1] * k,
    v[2] * c + x[2] * s + axis[2] * k,
  ];
}

/** Orthonormal body frame: f = forward, u = up, r = right (camera side when facing +X). */
export interface Frame {
  o: V3;
  f: V3;
  u: V3;
  r: V3;
}

export const frame = (o: V3 = [0, 0, 0]): Frame => ({ o, f: [1, 0, 0], u: [0, 1, 0], r: [0, 0, 1] });

/** Turn a frame: yaw toward the camera, pitch forward, roll toward the right side (degrees). */
export function turn(fr: Frame, yaw: number, pitch: number, roll: number, o: V3 = fr.o): Frame {
  let { f, u, r } = fr;
  if (yaw) {
    f = rotAxis(f, u, -yaw * DEG);
    r = rotAxis(r, u, -yaw * DEG);
  }
  if (pitch) {
    f = rotAxis(f, r, -pitch * DEG);
    u = rotAxis(u, r, -pitch * DEG);
  }
  if (roll) {
    u = rotAxis(u, f, roll * DEG);
    r = rotAxis(r, f, roll * DEG);
  }
  return { o, f: norm(f), u: norm(u), r: norm(r) };
}

/** Local (forward, up, right) coordinates to model space. */
export const at = (fr: Frame, x: number, y: number, z = 0): V3 => [
  fr.o[0] + fr.f[0] * x + fr.u[0] * y + fr.r[0] * z,
  fr.o[1] + fr.f[1] * x + fr.u[1] * y + fr.r[1] * z,
  fr.o[2] + fr.f[2] * x + fr.u[2] * y + fr.r[2] * z,
];
export const dirAt = (fr: Frame, x: number, y: number, z = 0): V3 =>
  norm([
    fr.f[0] * x + fr.u[0] * y + fr.r[0] * z,
    fr.f[1] * x + fr.u[1] * y + fr.r[1] * z,
    fr.f[2] * x + fr.u[2] * y + fr.r[2] * z,
  ]);

/** Two-bone IK. Returns the joint (elbow/knee) and the reachable end point. */
export function ik2(s: V3, target: V3, a: number, b: number, pole: V3): { mid: V3; end: V3 } {
  let d = sub(target, s);
  let l = len(d);
  const max = (a + b) * 0.998;
  const min = Math.abs(a - b) * 1.05 + 0.5;
  if (l < 1e-4) {
    d = [0, -1, 0];
    l = 1e-4;
  }
  const dirv = norm(d);
  const L = clamp(l, min, max);
  const end = mad(s, dirv, L);
  const ca = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1);
  const h = Math.sqrt(Math.max(0, 1 - ca * ca)) * a;
  let side = sub(pole, mul(dirv, dot(pole, dirv)));
  if (len(side) < 1e-4) side = cross(dirv, [0, 0, 1]);
  return { mid: add(mad(s, dirv, ca * a), mul(norm(side), h)), end };
}

/** Deterministic PRNG for baked detail (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
