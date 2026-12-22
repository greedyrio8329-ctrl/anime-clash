import type { LoadedAtlas } from '../anim/atlas.ts';
import { frameAt } from '../anim/clip.ts';
import { atlasRgba } from '../render/atlasPixels.ts';

/**
 * A baked atlas drawn onto a 2D canvas, for the select screen's portraits and previews. Frames come from the
 * same clip lookup the fight uses, so what the player picks is the art they will fight with.
 */
export class SpriteSheet {
  private readonly source: HTMLCanvasElement;

  constructor(readonly atlas: LoadedAtlas) {
    const { w, h } = atlas.meta;
    this.source = document.createElement('canvas');
    this.source.width = w;
    this.source.height = h;
    const ctx = this.source.getContext('2d');
    if (!ctx) throw new Error('2D canvas is unavailable');
    ctx.putImageData(new ImageData(atlasRgba(atlas), w, h), 0, 0);
  }

  /** Draws a looping clip with its feet at (x, y) on `ctx`, mirrored when facing is -1. */
  draw(ctx: CanvasRenderingContext2D, clip: string, ct: number, at: { x: number; y: number; scale: number; facing: 1 | -1 }): void {
    const fr = frameAt(this.atlas.meta, clip, ct);
    const [rx, ry, rw, rh] = fr.rect;
    if (rw <= 0 || rh <= 0) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(at.x, at.y);
    ctx.scale(at.facing * at.scale, at.scale);
    ctx.drawImage(this.source, rx, ry, rw, rh, fr.ox, fr.oy, rw, rh);
    ctx.restore();
  }
}
