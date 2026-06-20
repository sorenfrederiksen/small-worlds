import * as THREE from 'three';
import type { SpriteSheetDef } from '../core/types';
import { TextureCache } from './TextureCache';

/**
 * A resolved spritesheet: knows the grid layout and how to map a frame index
 * to UV offset/repeat values. One `SpriteSheet` is shared by every animator
 * that uses the same definition; per-instance materials clone the texture so
 * they can advance frames independently.
 */
export class SpriteSheet {
  readonly def: SpriteSheetDef;
  readonly texture: THREE.Texture;
  readonly columns: number;
  readonly rows: number;
  readonly frameCount: number;
  readonly fps: number;

  /** UV size of a single frame. */
  readonly frameRepeat: THREE.Vector2;

  constructor(def: SpriteSheetDef, cache: TextureCache, pixelated = true) {
    this.def = def;
    this.columns = Math.max(1, def.columns);
    this.rows = Math.max(1, def.rows);
    this.frameCount = this.columns * this.rows;
    this.fps = def.fps ?? 8;
    this.texture = cache.get(def.url, pixelated);
    this.frameRepeat = new THREE.Vector2(1 / this.columns, 1 / this.rows);
  }

  /** Write the UV offset for `frame` into `target`. Top-left origin. */
  uvOffset(frame: number, target: THREE.Vector2): THREE.Vector2 {
    const wrapped = ((frame % this.frameCount) + this.frameCount) % this.frameCount;
    const col = wrapped % this.columns;
    const row = Math.floor(wrapped / this.columns);
    // Three.js UV origin is bottom-left, so flip the row.
    target.set(col / this.columns, 1 - (row + 1) / this.rows);
    return target;
  }

  /** Aspect ratio (width / height) of a single frame, assuming square source pixels. */
  get frameAspect(): number {
    const img = this.texture.image as { width?: number; height?: number } | undefined;
    if (img?.width && img?.height) {
      return (img.width / this.columns) / (img.height / this.rows);
    }
    // Image may not be loaded yet; assume square frames until it is.
    return 1;
  }
}
