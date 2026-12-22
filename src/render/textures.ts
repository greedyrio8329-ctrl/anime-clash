import Phaser from 'phaser';
import type { LoadedAtlas } from '../anim/atlas.ts';
import { atlasRgba } from './atlasPixels.ts';

/**
 * Registers an atlas as a Phaser texture with one frame per drawing (frame name = drawing index).
 * A colour-family variant is registered under `<key>:<fam>`.
 */
export function addAtlasTexture(scene: Phaser.Scene, key: string, atlas: LoadedAtlas, fam = 0): void {
  const { w, h, frames } = atlas.meta;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is unavailable');
  ctx.putImageData(new ImageData(atlasRgba(atlas, fam), w, h), 0, 0);
  const name = fam ? `${key}:${fam}` : key;
  const tex = scene.textures.addCanvas(name, canvas);
  if (!tex) throw new Error(`Could not register texture ${name}`);
  frames.forEach((f, i) => {
    if (f[2]! > 0 && f[3]! > 0) tex.add(String(i), 0, f[0]!, f[1]!, f[2]!, f[3]!);
  });
}
