/**
 * Computes the sound of the game without playing it (OfflineAudioContext). Bundled by audio.spec.ts and run inside
 * the browser: the same mixer and the same sounds as in a match, asked for one picture at a time.
 */
import { PRESENTATION } from '@/data/presentation';
import { SOUND_NAMES } from '@/data/schemas/presentation';
import { Mixer, type Volumes } from '@/render/audio/mixer';
import { silence, type Hearing, type Levels, type Sound } from '@/render/audio/score';
import { RECIPES, bake, type Samples } from '@/render/audio/synth';

const RATE = 48_000;
const PICTURES = 30;
/** Seconds of each slice of the answer. */
const SLICE = 0.02;

export interface ProbeScene {
  seconds: number;
  volumes: Volumes;
  /** From that second on: levels of the two sectors (what is missing is 0). */
  levels?: { at: number; ours?: Partial<Levels>; theirs?: Partial<Levels> }[];
  sounds?: { at: number; sound: Sound }[];
}
export interface ProbeResult {
  peak: number;
  /** Loudness (RMS) of every slice, left and right. */
  left: number[];
  right: number[];
}

let samples: Samples | null = null;
/** Milliseconds of each step in the making of a sound. */
const cost: Record<string, string> = {};

async function render(scene: ProbeScene): Promise<ProbeResult> {
  const cfg = PRESENTATION.audio;
  if (!samples) {
    samples = {} as Samples;
    for (const name of SOUND_NAMES) {
      // The longest step is what a picture has to wait for.
      const recipe = RECIPES[name](cfg.timbre);
      const steps: number[] = [];
      for (let done: boolean | undefined = false; !done; ) {
        const from = performance.now();
        done = recipe.next().done;
        steps.push(performance.now() - from);
      }
      cost[name] = steps.map((s) => s.toFixed(0)).join(' ');
      samples[name] = bake(name, cfg.timbre);
    }
  }
  const ctx = new OfflineAudioContext(2, Math.round(scene.seconds * RATE), RATE);
  const mixer = new Mixer(ctx, samples, cfg);
  mixer.setVolumes(scene.volumes, 0.001);
  const left = [...(scene.sounds ?? [])];
  const picture = (at: number) => {
    const now = scene.levels?.findLast((l) => l.at <= at);
    const hearing: Hearing = { ours: { ...silence(), ...now?.ours }, theirs: { ...silence(), ...now?.theirs }, sounds: [] };
    while (left[0] && left[0].at <= at) hearing.sounds.push(left.shift()!.sound);
    mixer.play(hearing);
  };
  picture(0);
  for (let i = 1; i < scene.seconds * PICTURES; i++) {
    void ctx.suspend(i / PICTURES).then(() => {
      picture(i / PICTURES);
      void ctx.resume();
    });
  }
  const out = await ctx.startRendering();
  let peak = 0;
  const size = Math.round(SLICE * RATE);
  const channel = (n: number) => {
    const x = out.getChannelData(n);
    const slices: number[] = [];
    for (let from = 0; from + size <= x.length; from += size) {
      let power = 0;
      for (let i = from; i < from + size; i++) {
        const v = x[i] as number;
        power += v * v;
        peak = Math.max(peak, Math.abs(v));
      }
      slices.push(Math.sqrt(power / size));
    }
    return slices;
  };
  return { left: channel(0), right: channel(1), peak };
}

Object.assign(window, { probe: { render, cost } });
