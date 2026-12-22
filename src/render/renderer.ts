import Phaser from 'phaser';
import { frameAt } from '../anim/clip.ts';
import type { AtlasMeta } from '../shared/atlas.ts';

/** One thing to draw this frame. Stage units: x across, y up, z toward the camera (drawn in z order). */
export interface Draw {
  sheet: string;
  clip: string;
  ct: number;
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
  /** Colour family for material 1 (effects). 0 or 1 keep the baked colours. */
  fam?: number;
  alpha?: number;
  /** Scale about the feet. */
  scale?: number;
  /** Radius of a dark ground ellipse under the object. */
  shadow?: number;
}

/** Visible stage area in stage units: 540 x 300 at camera zoom 3 on a 1620 x 900 game. */
export const ZOOM = 3;
export const VIEW_CENTER = { x: 0, y: -110 };

/**
 * Draws baked sprites with Phaser. Each drawing is a frame of the sheet's texture. Stage y is up, Phaser y is
 * down, so world y = -stage y. Sprites are placed top-left at their baked offset, so no per-frame maths is
 * needed beyond the offset.
 */
export class SpriteRenderer {
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly shadows: Phaser.GameObjects.Ellipse[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly sheets: ReadonlyMap<string, AtlasMeta>) {
    // One shadow per fighter at most: a 6 v 6 match draws twelve.
    for (let i = 0; i < 16; i++) {
      const s = scene.add.ellipse(0, 0, 92, 20, 0x06060c, 0.4).setVisible(false);
      this.shadows.push(s);
    }
  }

  private image(i: number): Phaser.GameObjects.Image {
    while (this.images.length <= i) {
      this.images.push(this.scene.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setVisible(false));
    }
    return this.images[i]!;
  }

  draw(list: readonly Draw[]): number {
    const sorted = [...list].sort((a, b) => a.z - b.z);
    let n = 0;
    let sh = 0;
    for (const d of sorted) {
      const meta = this.sheets.get(d.sheet);
      if (!meta) throw new Error(`No sheet "${d.sheet}"`);
      const fr = frameAt(meta, d.clip, d.ct);
      const s = d.scale ?? 1;
      const key = d.sheet + (d.fam && d.fam !== 1 ? `:${d.fam}` : '');
      const img = this.image(n++);
      img.setTexture(key, String(fr.drawing));
      const ox = d.facing > 0 ? fr.ox : -fr.ox;
      // A negative x scale mirrors the drawing about its anchor, so the anchor moves with the offset.
      img.setScale(d.facing > 0 ? s : -s, s);
      img.setPosition(d.x + ox * s, -d.y + fr.oy * s);
      img.setAlpha(d.alpha ?? 1);
      img.setDepth(d.z);
      img.setVisible(true);
      if (d.shadow !== undefined && sh < this.shadows.length) {
        const e = this.shadows[sh++]!;
        e.setPosition(d.x, -d.y + 1);
        e.setScale(d.shadow / 46, d.shadow / 46);
        e.setDepth(d.z - 0.5);
        e.setVisible(true);
      }
    }
    for (let i = n; i < this.images.length; i++) this.images[i]!.setVisible(false);
    for (let i = sh; i < this.shadows.length; i++) this.shadows[i]!.setVisible(false);
    return n;
  }
}
