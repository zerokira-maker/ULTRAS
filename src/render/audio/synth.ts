/**
 * The sounds themselves, computed from the numbers of presentation/audio.json (sez. 16.5: no audio files).
 * Pure: plain samples between -1 and 1, the same on every machine, because the noise comes from a fixed seed.
 * What goes on for the whole match is a loop without a seam: everything in it repeats after its length.
 * Every recipe stops now and then (`yield`), so that who runs it can let a picture through.
 */
import { Rng } from '@/core/rng';
import type { AudioConfig, SoundName } from '@/data/schemas/presentation';

type Timbre = AudioConfig['timbre'];
type Bands = Timbre['crowd']['bands'];

const TURN = 2 * Math.PI;

/** Hundreds of thousands of values: a lighter generator (xorshift) than the one of the match, from the same kind of seed. */
function whiteNoise(length: number, seed: number): Float32Array {
  let x = Rng.fromSeed(seed).int(1, 0x7fffffff);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    out[i] = x / 0x80000000;
  }
  return out;
}

/** Adds to `out` one resonance of `input`. A loop is run twice, so that its end joins its start. */
function resonate(input: Float32Array, out: Float32Array, [hz, sharpness, weight]: Bands[number], rate: number, loop: boolean, shape?: Float32Array): void {
  const w = (TURN * hz) / rate;
  const alpha = Math.sin(w) / (2 * sharpness);
  const a0 = 1 + alpha;
  const [b, a1, a2] = [alpha / a0, (-2 * Math.cos(w)) / a0, (1 - alpha) / a0];
  // Same loudness for every resonance, whatever its width.
  const gain = weight / Math.sqrt(hz / sharpness);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let pass = loop ? 0 : 1; pass < 2; pass++) {
    for (let i = 0; i < input.length; i++) {
      const x = input[i] as number;
      const y = b * (x - x2) - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      if (pass === 1) out[i] = (out[i] as number) + y * gain * (shape ? (shape[i] as number) : 1);
    }
  }
}

/** Samples in which something slow is taken as a straight line. */
const SLOW = 64;

/** A slow random movement around 1, `hz` changes per second; it ends where it starts. */
function flutter(length: number, rate: number, hz: number, depth: number, seed: number): Float32Array {
  const rng = Rng.fromSeed(seed);
  const steps = Math.max(2, Math.round((length / rate) * hz));
  const points = Array.from({ length: steps }, () => 1 - depth + 2 * depth * rng.float());
  const value = (i: number) => {
    const at = ((i % length) / length) * steps;
    const k = Math.floor(at);
    const s = (1 - Math.cos((at - k) * Math.PI)) / 2;
    return (points[k] as number) * (1 - s) + (points[(k + 1) % steps] as number) * s;
  };
  const out = new Float32Array(length);
  for (let from = 0; from < length; from += SLOW) {
    const size = Math.min(SLOW, length - from);
    const [a, b] = [value(from), value(from + size)];
    for (let i = 0; i < size; i++) out[from + i] = a + ((b - a) * i) / size;
  }
  return out;
}

type Recipe = Generator<void, Float32Array>;

/** To the full scale. */
function finish(samples: Float32Array): Float32Array {
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] as number) / peak;
  return samples;
}

/** The same, after flattening the peaks: a denser sound, as a crowd is. */
function* dense(samples: Float32Array, drive: number): Recipe {
  let power = 0;
  for (let i = 0; i < samples.length; i++) power += (samples[i] as number) ** 2;
  const k = drive / (Math.sqrt(power / samples.length) * 2 || 1);
  for (let i = 0; i < samples.length; i++) {
    const v = (samples[i] as number) * k;
    samples[i] = v / Math.sqrt(1 + v * v);
  }
  yield;
  return finish(samples);
}

/** Many voices together: noise through the resonances of a mouth, each moving by itself. */
function* crowd(cfg: Timbre['crowd'], rate: number, seed: number): Recipe {
  const length = Math.round(cfg.seconds * rate);
  const noise = whiteNoise(length, seed);
  yield;
  const out = new Float32Array(length);
  for (const [i, band] of cfg.bands.entries()) {
    const shape = flutter(length, rate, cfg.flutter, cfg.depth, seed + 1 + i);
    resonate(noise, out, band, rate, true, shape);
    yield;
  }
  return yield* dense(out, cfg.drive);
}

/** The crowd whistles: people one over the other, each with his pitch and his slide, above a low murmur. */
function* whistles(cfg: Timbre['whistles'], rate: number, seed: number): Recipe {
  const out = yield* crowd(cfg, rate, seed);
  yield;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] as number) * cfg.murmur;
  const rng = Rng.fromSeed(seed + 99);
  const loud = cfg.loud / Math.sqrt(cfg.count);
  for (let n = 0; n < cfg.count; n++) {
    // One after the other around the loop: there is never a hole.
    const from = Math.floor(((n + rng.float()) / cfg.count) * out.length);
    const size = Math.round(rng.range(cfg.length[0], cfg.length[1]) * rate);
    const pitch = rng.range(cfg.pitch[0], cfg.pitch[1]);
    const slide = rng.range(-cfg.slide, cfg.slide);
    let phase = 0;
    for (let i = 0; i < size; i++) {
      const t = i / size;
      // Up and down again, for how loud it is and for how high.
      const arc = 4 * t * (1 - t);
      phase += (pitch * (1 + slide * arc)) / rate;
      const at = (from + i) % out.length;
      out[at] = (out[at] as number) + Math.sin(TURN * phase) * arc * loud;
    }
    if (n % 3 === 2) yield;
  }
  yield;
  return yield* dense(out, cfg.drive);
}

/** "Oooh": voices that swell together and sink, through the resonances of an O. */
function* gasp(cfg: Timbre['gasp'], rate: number, seed: number): Recipe {
  const length = Math.round(cfg.seconds * rate);
  const rng = Rng.fromSeed(seed);
  const voices = new Float32Array(length);
  for (let n = 0; n < cfg.voices; n++) {
    const pitch = rng.range(cfg.pitch[0], cfg.pitch[1]);
    const late = rng.float() * cfg.late * rate;
    let phase = rng.float();
    for (let i = Math.floor(late); i < length; i++) {
      phase += (pitch * (1 - ((1 - cfg.fall) * i) / length)) / rate;
      phase -= Math.floor(phase);
      voices[i] = (voices[i] as number) + phase * 2 - 1;
    }
    if (n % 8 === 7) yield;
  }
  const out = new Float32Array(length);
  for (const band of cfg.bands) resonate(voices, out, band, rate, false);
  yield;
  const swell = cfg.swell * rate;
  for (let i = 0; i < length; i++) {
    const up = i < swell ? Math.sin(((i / swell) * Math.PI) / 2) : 1;
    out[i] = (out[i] as number) * up * Math.pow(1 - i / length, cfg.fade);
  }
  return finish(out);
}

/** One hit of a big drum: the pitch drops at once, the skin rings a little, the stick is heard on top. */
function* drum(cfg: Timbre['drum'], rate: number, seed: number): Recipe {
  yield;
  const length = Math.round(cfg.seconds * rate);
  const noise = whiteNoise(length, seed);
  const out = new Float32Array(length);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    phase += (cfg.pitch[1] + (cfg.pitch[0] - cfg.pitch[1]) * Math.exp(-t / cfg.sweep)) / rate;
    const end = Math.min(1, (length - i) / (0.02 * rate));
    // Pushed hard, it has something for small loudspeakers too, which have no bass.
    const skin = Math.tanh(cfg.push * Math.sin(TURN * phase)) * Math.exp(-t / cfg.decay);
    out[i] = (skin + (noise[i] as number) * cfg.stick * Math.exp(-t / cfg.stickDecay)) * end;
  }
  return finish(out);
}

/** A pea whistle held: two notes that beat against each other, broken by the pea, and some breath. A loop. */
function* referee(cfg: Timbre['referee'], rate: number, seed: number): Recipe {
  const length = Math.round(cfg.seconds * rate);
  const breath = new Float32Array(length);
  resonate(whiteNoise(length, seed), breath, [(cfg.pitch[0] + cfg.pitch[1]) / 2, 3, 1], rate, true);
  finish(breath);
  yield;
  // Whole turns only: the end joins the start.
  const whole = (hz: number) => (Math.round((hz * length) / rate) * rate) / length;
  const [low, high, rattle] = [whole(cfg.pitch[0]), whole(cfg.pitch[1]), whole(cfg.rattle)];
  const out = new Float32Array(length);
  let a = 0;
  let b = 0;
  for (let i = 0; i < length; i++) {
    const pea = Math.sin((TURN * rattle * i) / rate);
    a += (low * (1 + cfg.wobble * pea)) / rate;
    b += (high * (1 + cfg.wobble * pea)) / rate;
    const tone = Math.sin(TURN * a) + cfg.second * Math.sin(TURN * b) + cfg.octave * Math.sin(2 * TURN * a);
    out[i] = (tone * (1 - cfg.breath) + (breath[i] as number) * cfg.breath * 2) * (1 - (cfg.depth * (1 + pea)) / 2);
  }
  return finish(out);
}

export type Samples = Record<SoundName, Float32Array>;

export const RECIPES: Record<SoundName, (cfg: Timbre) => Recipe> = {
  crowd: (t) => crowd(t.crowd, t.rate, t.seed),
  roar: (t) => crowd(t.roar, t.rate, t.seed + 100),
  whistles: (t) => whistles(t.whistles, t.rate, t.seed + 200),
  gasp: (t) => gasp(t.gasp, t.rate, t.seed + 300),
  drum: (t) => drum(t.drum, t.rate, t.seed + 400),
  referee: (t) => referee(t.referee, t.rate, t.seed + 500),
};

/** A sound all in one go. */
export function bake(name: SoundName, cfg: Timbre): Float32Array {
  const recipe = RECIPES[name](cfg);
  for (;;) {
    const { done, value } = recipe.next();
    if (done) return value;
  }
}
