import { clamp } from "../core/math";

export interface SoundPlayerOptions {
  /** Start muted. */
  muted?: boolean;
  /** Master volume, 0..1. Default 1. */
  volume?: number;
}

/** Per-play options. */
export interface PlayOptions {
  /** Volume for this sound, 0..1. Default 1. */
  volume?: number;
  /** Random pitch variation, e.g. 0.1 = ±10%, for variety. Default 0. */
  detune?: number;
}

/**
 * A tiny Web Audio player for short sprite-animation sound effects.
 *
 * It is created lazily: no `AudioContext` exists until the first sound is
 * actually played or preloaded, so worlds with no sounds pay nothing. Buffers
 * are fetched and decoded once, then cached and reused for overlapping
 * playback. Honours browser autoplay rules by resuming the context on the first
 * pointer/key interaction.
 */
export class SoundPlayer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Set<string>();
  private resumeBound = false;
  private _muted: boolean;
  private _volume: number;

  constructor(options: SoundPlayerOptions = {}) {
    this._muted = options.muted ?? false;
    this._volume = clamp(options.volume ?? 1, 0, 1);
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(value: boolean) {
    this._muted = value;
    this.applyMasterGain();
  }

  get volume(): number {
    return this._volume;
  }

  set volume(value: number) {
    this._volume = clamp(value, 0, 1);
    this.applyMasterGain();
  }

  /** Fetch and decode a sound ahead of time so the first play is instant. */
  preload(url: string): void {
    this.load(url);
  }

  /** Play a cached sound. If not yet loaded, kicks off loading and skips this call. */
  play(url: string, options: PlayOptions = {}): void {
    if (this._muted) return;
    const context = this.ensureContext();
    if (!context || !this.master) return;

    const buffer = this.buffers.get(url);
    if (!buffer) {
      this.load(url);
      return;
    }
    if (context.state === "suspended") void context.resume?.();

    const source = context.createBufferSource();
    source.buffer = buffer;
    if (options.detune) {
      source.detune.value = (Math.random() * 2 - 1) * options.detune * 1200;
    }
    const gain = context.createGain();
    gain.gain.value = clamp(options.volume ?? 1, 0, 1);
    source.connect(gain).connect(this.master);
    source.start();
  }

  dispose(): void {
    void this.context?.close?.();
    this.context = null;
    this.master = null;
    this.buffers.clear();
    this.loading.clear();
  }

  private applyMasterGain(): void {
    if (this.master) this.master.gain.value = this._muted ? 0 : this._volume;
  }

  private ensureContext(): AudioContext | null {
    if (this.context) return this.context;
    if (typeof window === "undefined") return null;
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;

    this.context = new Ctor();
    this.master = this.context.createGain();
    this.applyMasterGain();
    this.master.connect(this.context.destination);
    this.bindResume();
    return this.context;
  }

  private bindResume(): void {
    if (this.resumeBound || typeof window === "undefined") return;
    this.resumeBound = true;
    const resume = (): void => void this.context?.resume?.();
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
  }

  private load(url: string): void {
    if (this.buffers.has(url) || this.loading.has(url)) return;
    const context = this.ensureContext();
    if (!context) return;
    this.loading.add(url);
    fetch(url)
      .then((res) => res.arrayBuffer())
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => {
        this.buffers.set(url, buffer);
        this.loading.delete(url);
      })
      .catch(() => this.loading.delete(url));
  }
}
