import * as THREE from "three";
import type { SpriteAnimationDef } from "../core/types";
import type { SoundPlayer } from "../audio/SoundPlayer";
import { SpriteSheet } from "./SpriteSheet";

/** Callback fired when a non-looping animation reaches its final frame. */
export type AnimationEndHandler = (name: string) => void;

/**
 * Drives frame playback for a single sprite by mutating its texture's UV
 * offset. Designed to be cheap to `update()` every frame for hundreds of
 * sprites: no allocations in the hot path, integer frame stepping only.
 *
 * Optionally plays per-animation sounds (see {@link SpriteAnimationDef.sound})
 * via a shared {@link SoundPlayer}.
 */
export class SpriteAnimator {
  readonly sheet: SpriteSheet;
  /** Per-instance texture clone so each sprite can show a different frame. */
  readonly texture: THREE.Texture;

  private current: SpriteAnimationDef | null = null;
  private currentName = "";
  private frameIndex = 0;
  private elapsed = 0;
  private finished = false;
  private readonly tmp = new THREE.Vector2();
  private readonly sound: SoundPlayer | null;

  onEnd: AnimationEndHandler | null = null;

  constructor(sheet: SpriteSheet, sound: SoundPlayer | null = null) {
    this.sheet = sheet;
    this.sound = sound;
    this.texture = sheet.texture.clone();
    this.texture.needsUpdate = true;
    this.texture.repeat.copy(sheet.frameRepeat);

    // Preload any animation sounds so the first play is instant.
    if (sound) {
      for (const def of Object.values(sheet.def.animations)) {
        if (def.sound)
          sound.preload(
            typeof def.sound === "string" ? def.sound : def.sound.url,
          );
      }
    }
  }

  get name(): string {
    return this.currentName;
  }

  get isFinished(): boolean {
    return this.finished;
  }

  /** Start playing a named animation. No-op if it is already the active one. */
  play(name: string, restart = false): void {
    if (this.currentName === name && !restart) return;
    const def = this.sheet.def.animations[name];
    if (!def) return;
    this.current = def;
    this.currentName = name;
    this.frameIndex = 0;
    this.elapsed = 0;
    this.finished = false;
    this.applyFrame();
    this.playSoundForFrame(0);
  }

  /** Advance playback by `dt` seconds. */
  update(dt: number): void {
    if (!this.current || this.finished) return;
    const def = this.current;
    const fps = def.fps ?? this.sheet.fps;
    const frameDuration = fps > 0 ? 1 / fps : Infinity;

    this.elapsed += dt;
    while (this.elapsed >= frameDuration) {
      this.elapsed -= frameDuration;
      this.frameIndex++;
      if (this.frameIndex >= def.frames.length) {
        if (def.loop === false) {
          this.frameIndex = def.frames.length - 1;
          this.finished = true;
          this.applyFrame();
          this.onEnd?.(this.currentName);
          return;
        }
        this.frameIndex = 0;
      }
      this.applyFrame();
      this.playSoundForFrame(this.frameIndex);
    }
  }

  private playSoundForFrame(frameInAnim: number): void {
    const snd = this.current?.sound;
    if (!snd || !this.sound) return;
    const def = typeof snd === "string" ? { url: snd } : snd;
    const on = def.on ?? [0];
    if (on.includes(frameInAnim)) {
      this.sound.play(def.url, { volume: def.volume, detune: def.detune });
    }
  }

  private applyFrame(): void {
    if (!this.current) return;
    const frame = this.current.frames[this.frameIndex] ?? 0;
    this.sheet.uvOffset(frame, this.tmp);
    this.texture.offset.copy(this.tmp);
  }

  dispose(): void {
    this.texture.dispose();
  }
}
