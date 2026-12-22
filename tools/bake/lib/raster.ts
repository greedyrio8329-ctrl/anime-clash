import { type V3, add, cross, dot, len, mad, mul, norm, sub } from './vec.ts';

/**
 * Low-res pixel-art rasteriser.
 *
 * Geometry is drawn supersampled into a z-buffer, then resolved to one decision per output pixel
 * (majority material, averaged normal, contour lines, cast shade). Nothing is anti-aliased: every
 * output pixel is a palette index plus a normal, which is what the runtime lights.
 */

/** Per-sample surface callback: returns a material id. `u` runs around, `v` along the part (0..1). */
export type MatFn = (u: number, v: number) => number;

export interface Part {
  /** Contour group: lines are drawn where different groups overlap. */
  group: number;
  mat: number | MatFn;
  /** Static shade bias, -2..2, optionally painted across the surface (creases, highlights). */
  shade?: number | MatFn;
  /** Depth nudge toward the camera, in px. */
  bias?: number;
  /** Skip inner contour lines against this part. */
  noLine?: boolean;
}

/** Shade slots stored in the low 3 bits of an index. */
export const SHADE = { LINE: 0, DEEP: 1, DARK: 2, MID: 3, LIGHT: 4, SPEC: 5, GLOW: 6 } as const;

export const packIndex = (mat: number, shade: number): number => (mat << 3) | shade;

export interface PixelFrame {
  w: number;
  h: number;
  /** Palette index; 0 is transparent. */
  idx: Uint8Array;
  nx: Int8Array;
  ny: Int8Array;
  z: Float32Array;
  group: Uint8Array;
}

const TILT = 11 * (Math.PI / 180);
const CT = Math.cos(TILT);
const ST = Math.sin(TILT);

export class Raster {
  readonly w: number;
  readonly h: number;
  readonly ss: number;
  readonly ax: number;
  readonly ay: number;
  readonly scale: number;
  private readonly W: number;
  private readonly H: number;
  private readonly zb: Float32Array;
  private readonly mb: Uint8Array;
  private readonly gb: Uint8Array;
  private readonly sb: Int8Array;
  private readonly nxb: Float32Array;
  private readonly nyb: Float32Array;
  private minX = 0;
  private maxX = 0;
  private minY = 0;
  private maxY = 0;

  /** (ax, ay) is the output pixel of the model origin (between the feet). */
  constructor(w: number, h: number, ax: number, ay: number, ss = 4, scale = 1) {
    this.w = w;
    this.h = h;
    this.ax = ax;
    this.ay = ay;
    this.ss = ss;
    this.scale = scale;
    this.W = w * ss;
    this.H = h * ss;
    const n = this.W * this.H;
    this.zb = new Float32Array(n);
    this.mb = new Uint8Array(n);
    this.gb = new Uint8Array(n);
    this.sb = new Int8Array(n);
    this.nxb = new Float32Array(n);
    this.nyb = new Float32Array(n);
    this.clear();
  }

  clear(): void {
    this.zb.fill(-1e9);
    this.mb.fill(0);
    this.minX = this.W;
    this.maxX = -1;
    this.minY = this.H;
    this.maxY = -1;
  }

  /** Model space to output pixel space (fractional). */
  project(p: V3): [number, number, number] {
    const s = this.scale;
    return [this.ax + p[0] * s, this.ay - (p[1] * CT - p[2] * ST) * s, (p[2] * CT + p[1] * ST * 0.12) * s];
  }

  /** Triangle with per-vertex normals and uv. */
  tri(p: Part, a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, ua: number, va: number, ub: number, vb: number, uc: number, vc: number): void {
    const { ss, W, H } = this;
    const A = this.project(a);
    const B = this.project(b);
    const C = this.project(c);
    const ax = A[0] * ss, ay = A[1] * ss, bx = B[0] * ss, by = B[1] * ss, cx = C[0] * ss, cy = C[1] * ss;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    if (x1 < x0 || y1 < y0) return;
    const inv = 1 / area;
    const bias = (p.bias ?? 0) * this.scale;
    const matFn = typeof p.mat === 'function' ? p.mat : null;
    const matId = typeof p.mat === 'number' ? p.mat : 0;
    const shadeFn = typeof p.shade === 'function' ? p.shade : null;
    const shade = typeof p.shade === 'number' ? p.shade : 0;
    const group = p.group | (p.noLine ? 0x80 : 0);
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const wa = ((bx - px) * (cy - py) - (cx - px) * (by - py)) * inv;
        const wb = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) * inv;
        const wc = 1 - wa - wb;
        if (wa < -1e-5 || wb < -1e-5 || wc < -1e-5) continue;
        const z = A[2] * wa + B[2] * wb + C[2] * wc + bias;
        const i = y * W + x;
        if (z <= this.zb[i]!) continue;
        const u = ua * wa + ub * wb + uc * wc;
        const v = va * wa + vb * wb + vc * wc;
        const m = matFn ? matFn(u, v) : matId;
        if (m === 0) continue;
        this.zb[i] = z;
        this.mb[i] = m;
        this.gb[i] = group;
        this.sb[i] = shadeFn ? shadeFn(u, v) : shade;
        let nx = na[0] * wa + nb[0] * wb + nc[0] * wc;
        let ny = na[1] * wa + nb[1] * wb + nc[1] * wc;
        const nz = na[2] * wa + nb[2] * wb + nc[2] * wc;
        const l = Math.hypot(nx, ny, nz) || 1;
        const flip = nz < 0 ? -1 : 1;
        nx = (nx / l) * flip;
        ny = (ny / l) * flip;
        this.nxb[i] = nx;
        this.nyb[i] = ny;
      }
    }
    if (x0 < this.minX) this.minX = x0;
    if (x1 > this.maxX) this.maxX = x1;
    if (y0 < this.minY) this.minY = y0;
    if (y1 > this.maxY) this.maxY = y1;
  }

  quad(p: Part, a: V3, b: V3, c: V3, d: V3, na: V3, nb: V3, nc: V3, nd: V3, uv: readonly number[]): void {
    this.tri(p, a, b, c, na, nb, nc, uv[0]!, uv[1]!, uv[2]!, uv[3]!, uv[4]!, uv[5]!);
    this.tri(p, a, c, d, na, nc, nd, uv[0]!, uv[1]!, uv[4]!, uv[5]!, uv[6]!, uv[7]!);
  }

  /** Collapse the supersampled buffers to final pixels. */
  resolve(): PixelFrame {
    const { w, h, ss, W } = this;
    const n = w * h;
    const mat = new Uint8Array(n);
    const shade = new Int8Array(n);
    const nx = new Float32Array(n);
    const ny = new Float32Array(n);
    const z = new Float32Array(n).fill(-1e9);
    const group = new Uint8Array(n);
    const need = Math.ceil(ss * ss * 0.46);
    const counts = new Uint16Array(256);
    const x0 = Math.max(0, Math.floor(this.minX / ss));
    const x1 = Math.min(w - 1, Math.floor(this.maxX / ss));
    const y0 = Math.max(0, Math.floor(this.minY / ss));
    const y1 = Math.min(h - 1, Math.floor(this.maxY / ss));

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let hit = 0;
        let best = 0;
        let bestC = 0;
        const touched: number[] = [];
        for (let sy = 0; sy < ss; sy++) {
          let i = (y * ss + sy) * W + x * ss;
          for (let sx = 0; sx < ss; sx++, i++) {
            const m = this.mb[i]!;
            if (!m) continue;
            hit++;
            if (counts[m]! === 0) touched.push(m);
            const c = ++counts[m]!;
            if (c > bestC) {
              bestC = c;
              best = m;
            }
          }
        }
        for (const m of touched) counts[m] = 0;
        if (hit < need) continue;
        let anx = 0, any = 0, az = -1e9, as = 0, c = 0, ag = 0;
        for (let sy = 0; sy < ss; sy++) {
          let i = (y * ss + sy) * W + x * ss;
          for (let sx = 0; sx < ss; sx++, i++) {
            if (this.mb[i] !== best) continue;
            anx += this.nxb[i]!;
            any += this.nyb[i]!;
            as += this.sb[i]!;
            if (this.zb[i]! > az) {
              az = this.zb[i]!;
              ag = this.gb[i]!;
            }
            c++;
          }
        }
        const o = y * w + x;
        mat[o] = best;
        nx[o] = anx / c;
        ny[o] = any / c;
        shade[o] = Math.round(as / c);
        z[o] = az;
        group[o] = ag;
      }
    }
    return finish(w, h, mat, shade, nx, ny, z, group, this.scale);
  }
}

/** Contour lines, cast shade, normal smoothing and orphan-pixel cleanup. */
function finish(
  w: number, h: number, mat: Uint8Array, shade: Int8Array, nx: Float32Array, ny: Float32Array,
  z: Float32Array, group: Uint8Array, scale: number,
): PixelFrame {
  const n = w * h;
  const out = new Uint8Array(n);
  const onx = new Int8Array(n);
  const ony = new Int8Array(n);
  const slot = new Int8Array(n);

  // Orphan cleanup: a lone pixel of one material inside another reads as noise at this scale.
  const clean = new Uint8Array(mat);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const m = mat[i]!;
      if (!m) continue;
      const a = mat[i - 1]!, b = mat[i + 1]!, c = mat[i - w]!, d = mat[i + w]!;
      if (a !== m && b !== m && c !== m && d !== m) {
        const pick = a && (a === b || a === c || a === d) ? a : b && (b === c || b === d) ? b : c && c === d ? c : 0;
        if (pick) clean[i] = pick;
      }
    }
  }
  mat = clean;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mat[i]) continue;
      // Smooth normals inside one group so light bands form clean clusters.
      let sx = nx[i]! * 2, sy = ny[i]! * 2, c = 2;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X;
          if (!mat[j] || (group[j]! & 0x7f) !== (group[i]! & 0x7f) || Math.abs(z[j]! - z[i]!) > 3 * scale) continue;
          sx += nx[j]!;
          sy += ny[j]!;
          c++;
        }
      }
      onx[i] = Math.max(-127, Math.min(127, Math.round((sx / c) * 127)));
      ony[i] = Math.max(-127, Math.min(127, Math.round((sy / c) * 127)));

      let s = SHADE.MID + shade[i]!;
      // Cast shade: something nearer sits up and to the light side of this pixel.
      const reach = Math.round(3 * scale);
      for (let k = 1; k <= reach; k++) {
        const X = x - (k >> 1), Y = y - k;
        if (X < 0 || Y < 0) break;
        const j = Y * w + X;
        if (mat[j] && z[j]! - z[i]! > 4 * scale) {
          s -= 1;
          break;
        }
      }
      slot[i] = Math.max(SHADE.DEEP, Math.min(SHADE.SPEC, s));
    }
  }

  // Inner contours: darken the farther side where two groups overlap.
  const line = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!mat[i]) continue;
      const g = group[i]!;
      for (const j of [i - 1, i + 1, i - w, i + w]) {
        if (!mat[j]) continue;
        const gj = group[j]!;
        const dz = z[j]! - z[i]!;
        if ((gj & 0x7f) !== (g & 0x7f)) {
          if (!((gj | g) & 0x80) && dz > 1.1 * scale) line[i] = 1;
        } else if (dz > 5.5 * scale) line[i] = Math.max(line[i]!, 2);
      }
    }
  }
  for (let i = 0; i < n; i++) {
    if (!mat[i]) continue;
    const s = line[i] === 1 ? SHADE.LINE : line[i] === 2 ? Math.max(SHADE.DEEP, slot[i]! - 1) : slot[i]!;
    out[i] = packIndex(mat[i]!, s);
  }

  // Outer contour: one pixel outside the silhouette, tinted by its material's line colour.
  const res = new Uint8Array(out);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (out[i]) continue;
      let src = 0;
      for (const j of [i + w, i - w, i - 1, i + 1]) {
        if (out[j]) {
          src = j;
          break;
        }
      }
      if (!src) continue;
      res[i] = packIndex(out[src]! >> 3, SHADE.LINE);
      onx[i] = onx[src]!;
      ony[i] = ony[src]!;
      z[i] = z[src]!;
      group[i] = group[src]!;
    }
  }
  return { w, h, idx: res, nx: onx, ny: ony, z, group };
}

// ---------------------------------------------------------------------------
// Primitive builders
// ---------------------------------------------------------------------------

export interface TubeOpts {
  seg?: number;
  /** Reference direction for the ellipse's first radius. */
  axis?: V3;
  capStart?: boolean;
  capEnd?: boolean;
  /** Round the caps into domes instead of flat discs. */
  round?: boolean;
}

/** Lofted elliptical tube through `pts`. `ra` is the radius along `axis`, `rb` the one across it. */
export function tube(r: Raster, p: Part, pts: readonly V3[], ra: readonly number[], rb: readonly number[] = ra, o: TubeOpts = {}): void {
  const seg = o.seg ?? 10;
  const n = pts.length;
  const rings: V3[][] = [];
  const norms: V3[][] = [];
  const dists: number[] = [0];
  for (let i = 1; i < n; i++) dists.push(dists[i - 1]! + len(sub(pts[i]!, pts[i - 1]!)));
  const total = dists[n - 1]! || 1;
  let ref: V3 = o.axis ?? [0, 0, 1];
  for (let i = 0; i < n; i++) {
    const t = norm(sub(pts[Math.min(n - 1, i + 1)]!, pts[Math.max(0, i - 1)]!));
    let a = sub(ref, mul(t, dot(ref, t)));
    if (len(a) < 1e-3) a = cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    a = norm(a);
    if (!o.axis) ref = a;
    const b = cross(t, a);
    const ring: V3[] = [];
    const nr: V3[] = [];
    const A = Math.max(0.01, ra[i]!);
    const B = Math.max(0.01, rb[i]!);
    for (let s = 0; s < seg; s++) {
      const th = (s / seg) * Math.PI * 2;
      const c = Math.cos(th), si = Math.sin(th);
      ring.push(add(pts[i]!, add(mul(a, c * A), mul(b, si * B))));
      nr.push(norm(add(mul(a, c / A), mul(b, si / B))));
    }
    rings.push(ring);
    norms.push(nr);
  }
  for (let i = 0; i < n - 1; i++) {
    const v0 = dists[i]! / total, v1 = dists[i + 1]! / total;
    for (let s = 0; s < seg; s++) {
      const s2 = (s + 1) % seg;
      const u0 = s / seg, u1 = (s + 1) / seg;
      r.quad(p, rings[i]![s]!, rings[i]![s2]!, rings[i + 1]![s2]!, rings[i + 1]![s]!,
        norms[i]![s]!, norms[i]![s2]!, norms[i + 1]![s2]!, norms[i + 1]![s]!, [u0, v0, u1, v0, u1, v1, u0, v1]);
    }
  }
  const cap = (i: number, dir: V3, v: number): void => {
    const R = Math.min(ra[i]!, rb[i]!);
    const tip = o.round ? mad(pts[i]!, dir, R * 0.85) : pts[i]!;
    for (let s = 0; s < seg; s++) {
      const s2 = (s + 1) % seg;
      r.tri(p, rings[i]![s]!, rings[i]![s2]!, tip, o.round ? norms[i]![s]! : dir, o.round ? norms[i]![s2]! : dir, dir, s / seg, v, (s + 1) / seg, v, 0.5, v);
    }
  };
  if (o.capStart !== false) cap(0, norm(sub(pts[0]!, pts[1]!)), 0);
  if (o.capEnd !== false) cap(n - 1, norm(sub(pts[n - 1]!, pts[n - 2]!)), 1);
}

/** Ellipsoid with explicit axes (already scaled). `u` wraps around the `up` axis starting at `fwd`. */
export function ellipsoid(r: Raster, p: Part, c: V3, fwd: V3, up: V3, right: V3, seg = 12, rows = 8): void {
  const lf = len(fwd), lu = len(up), lr = len(right);
  const f = norm(fwd), u = norm(up), rt = norm(right);
  const P = (i: number, j: number): [V3, V3] => {
    const phi = (i / rows) * Math.PI - Math.PI / 2;
    const th = (j / seg) * Math.PI * 2;
    const cp = Math.cos(phi), sp = Math.sin(phi), ct = Math.cos(th), st = Math.sin(th);
    const pos = add(add(mad(c, f, cp * ct * lf), mul(u, sp * lu)), mul(rt, cp * st * lr));
    const nn = norm(add(add(mul(f, (cp * ct) / lf), mul(u, sp / lu)), mul(rt, (cp * st) / lr)));
    return [pos, nn];
  };
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < seg; j++) {
      const [a, na] = P(i, j);
      const [b, nb] = P(i, j + 1);
      const [d, nd] = P(i + 1, j + 1);
      const [e, ne] = P(i + 1, j);
      r.quad(p, a, b, d, e, na, nb, nd, ne, [j / seg, i / rows, (j + 1) / seg, i / rows, (j + 1) / seg, (i + 1) / rows, j / seg, (i + 1) / rows]);
    }
  }
}

/** Two-sided cloth sheet from a grid of columns (each column is a chain, top to bottom). */
export function sheet(r: Raster, p: Part, cols: readonly (readonly V3[])[], closed = false): void {
  const n = cols.length;
  const rows = cols[0]!.length;
  const nrm: V3[][] = cols.map((col, i) =>
    col.map((_, k) => {
      const l = closed ? cols[(i - 1 + n) % n]! : cols[Math.max(0, i - 1)]!;
      const q = closed ? cols[(i + 1) % n]! : cols[Math.min(n - 1, i + 1)]!;
      const across = sub(q[k]!, l[k]!);
      const down = sub(col[Math.min(rows - 1, k + 1)]!, col[Math.max(0, k - 1)]!);
      return norm(cross(down, across));
    }),
  );
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < rows - 1; k++) {
      const u0 = i / last, u1 = (i + 1) / last, v0 = k / (rows - 1), v1 = (k + 1) / (rows - 1);
      r.quad(p, cols[i]![k]!, cols[j]![k]!, cols[j]![k + 1]!, cols[i]![k + 1]!, nrm[i]![k]!, nrm[j]![k]!, nrm[j]![k + 1]!, nrm[i]![k + 1]!, [u0, v0, u1, v0, u1, v1, u0, v1]);
    }
  }
}

/** Flat ribbon that always shows its width to the camera - scarf tails, headband ends, smears. */
export function ribbon(r: Raster, p: Part, pts: readonly V3[], width: readonly number[], nrmBias: V3 = [0, 0.3, 1]): void {
  const n = pts.length;
  const L: V3[] = [];
  const R: V3[] = [];
  for (let i = 0; i < n; i++) {
    const t = sub(pts[Math.min(n - 1, i + 1)]!, pts[Math.max(0, i - 1)]!);
    const s = norm([-t[1], t[0], 0]);
    L.push(mad(pts[i]!, s, width[i]! / 2));
    R.push(mad(pts[i]!, s, -width[i]! / 2));
  }
  const nn = norm(nrmBias);
  for (let i = 0; i < n - 1; i++) {
    const v0 = i / (n - 1), v1 = (i + 1) / (n - 1);
    r.quad(p, L[i]!, R[i]!, R[i + 1]!, L[i + 1]!, nn, nn, nn, nn, [0, v0, 1, v0, 1, v1, 0, v1]);
  }
}
