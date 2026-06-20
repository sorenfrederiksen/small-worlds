/**
 * Procedurally generated sound effects as WAV data URIs, so the example needs
 * no audio asset files (mirroring the procedurally-drawn spritesheets). In a
 * real project you'd point an animation's `sound.url` at an .mp3/.ogg instead.
 */

const SAMPLE_RATE = 11025;

/** Encode mono float samples (-1..1) as a base64 WAV data URI. */
function toWav(samples: Float32Array): string {
  const len = samples.length;
  const buffer = new ArrayBuffer(44 + len * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++)
      view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + len * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, len * 2, true);

  for (let i = 0; i < len; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++)
    binary += String.fromCharCode(bytes[i]);
  return "data:audio/wav;base64," + btoa(binary);
}

interface ToneOptions {
  duration: number;
  /** Frequency in Hz, or a function of progress (0..1) for sweeps. */
  freq: number | ((p: number) => number);
  /** Exponential decay rate of the amplitude envelope. Default 5. */
  decay?: number;
  /** Mix in white noise (0..1). Default 0. */
  noise?: number;
  type?: "sine" | "square";
}

function tone(opts: ToneOptions): string {
  const { duration, decay = 5, noise = 0, type = "sine" } = opts;
  const n = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const f = typeof opts.freq === "function" ? opts.freq(p) : opts.freq;
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    const wave =
      type === "square" ? Math.sign(Math.sin(phase)) : Math.sin(phase);
    const env = Math.exp(-decay * p);
    const noiseSample = noise ? (Math.random() * 2 - 1) * noise : 0;
    samples[i] = (wave * (1 - noise) + noiseSample) * env;
  }
  return toWav(samples);
}

/** A short rising chirp — a friendly greeting. */
export const chirp = tone({
  duration: 0.18,
  freq: (p) => 600 + p * 700,
  decay: 6,
});

/** A low, noisy boom — an explosion. */
export const boom = tone({
  duration: 0.5,
  freq: (p) => 120 - p * 60,
  decay: 4,
  noise: 0.7,
});

/** A wavering high tone — a scream. */
export const screamTone = tone({
  duration: 0.4,
  freq: (p) => 820 + Math.sin(p * 40) * 120,
  decay: 2.5,
});
