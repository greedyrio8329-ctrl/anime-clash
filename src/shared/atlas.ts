import type { Material } from './palette.ts';

/** Playback data for one clip. Arrays run per drawn frame. */
export interface ClipMeta {
  len: number;
  loop: boolean;
  /** Drawing index into AtlasMeta.frames. */
  f: number[];
  /** Tick each drawing starts on. */
  t: number[];
  /** Attachment points: 3 numbers (x forward, y up, z to camera) per socket per drawing. */
  s: number[];
}

/** Written by the sprite baker or the Aseprite importer, read by the game. */
export interface AtlasMeta {
  id: string;
  w: number;
  h: number;
  /** x, y, w, h, offset x and offset y from the feet (y down). */
  frames: number[][];
  sockets: string[];
  clips: Record<string, ClipMeta>;
  materials: (Material | null)[];
  alt: (Material | null)[];
}
