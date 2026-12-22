import type { Material } from '../../../src/shared/palette.ts';
import { type PixelFrame, type Raster, SHADE, packIndex } from './raster.ts';
import type { ChainDef, Face, Pose, Proportions, Skeleton } from './rig.ts';
import { type Frame, type V3, at, dirAt } from './vec.ts';

/** Everything the baker needs to draw one fighter. Pure geometry - no gameplay data lives here. */
export interface CharacterModel {
  id: string;
  body: Proportions;
  materials: readonly (Material | null)[];
  /** Alternate colours, by material id. */
  altMaterials: readonly (Material | null)[];
  chains: readonly ChainDef[];
  draw(r: Raster, s: Skeleton, chains: ReadonlyMap<string, readonly V3[]>, pose: Pose): void;
  /** Pixel-authored face, stamped after rasterising. */
  face(f: PixelFrame, r: Raster, s: Skeleton, face: Face): void;
  /** Named attachment points exported for the runtime (effects, trails, lights). */
  sockets(s: Skeleton): Record<string, V3>;
}

/**
 * Stamp a tiny hand-drawn pixel pattern at a 3D point. Characters map through `key` to packed palette
 * indices; '.' is transparent. The stamp turns in quarter-pixel steps with the head and is depth
 * tested, so hair and arms still cover it.
 */
export function stamp(
  f: PixelFrame, r: Raster, p: V3, rows: readonly string[], key: Readonly<Record<string, number>>,
  angle: number, onlyGroup: number, zPad = 3,
): void {
  const [px, py, pz] = r.project(p);
  const h = rows.length;
  const w = Math.max(...rows.map((s) => s.length));
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const rad = Math.ceil(Math.hypot(w, h) / 2) + 1;
  const cx = Math.round(px - 0.5);
  const cy = Math.round(py - 0.5);
  const ox = Math.floor((w - 1) / 2);
  const oy = Math.floor((h - 1) / 2);
  const plain = Math.abs(angle) < 0.2;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const lx = Math.round(plain ? dx : dx * c - dy * s) + ox;
      const ly = Math.round(plain ? dy : dx * s + dy * c) + oy;
      const ch = rows[ly]?.[lx];
      if (!ch || ch === '.' || ch === ' ') continue;
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= f.w || y >= f.h) continue;
      const i = y * f.w + x;
      if (!f.idx[i] || (f.group[i]! & 0x7f) !== onlyGroup || f.z[i]! > pz + zPad * r.scale) continue;
      const v = key[ch];
      if (v !== undefined) f.idx[i] = v;
    }
  }
}

/** Screen-space roll of the head, used to turn face stamps. */
export function headAngle(h: Frame): number {
  return Math.atan2(-h.u[0], h.u[1]) * -1;
}

/** True when a point on the head faces the camera. */
export const facesCamera = (h: Frame, x: number, y: number, z: number, min = 0.12): boolean => dirAt(h, x, y, z)[2] > min;

export const headPoint = (h: Frame, x: number, y: number, z: number): V3 => at(h, x, y, z);

export const px = (mat: number, slot: number = SHADE.MID): number => packIndex(mat, slot);
