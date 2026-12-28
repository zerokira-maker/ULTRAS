/**
 * Plays what the score asks for with the Web Audio API (sez. 16.5). It works on any audio context: the live one,
 * or one that computes the sound without playing it (that is how the tests check it).
 *
 *   crowds (loops) -> side -> duck -> ambience \
 *   roars  (loops) -> side ---------> effects   > general -> limiter -> gate -> out
 *   referee, gasps ----------------->          /     (drums and whistles of the crowd are ambience)
 *
 * Nothing piles up: crowds are six loops whose level changes, and single sounds have a fixed number of voices.
 */
import type { AudioConfig, SoundName, VolumeName } from '@/data/schemas/presentation';
import { CURVE, type Curva, type Hearing, type Levels, type Sound } from './score';
import type { Samples } from './synth';

export type Volumes = Record<VolumeName, number>;

/** Sounds that go on for the whole match, one for each sector. */
const LOOPS = ['crowd', 'roar', 'whistles'] as const satisfies readonly (SoundName & keyof Levels)[];
type LoopName = (typeof LOOPS)[number];
/** Places kept for the referee: his whistle, and the one it cuts short. */
const REFEREE = 2;
/** Changes of level smaller than this are not heard. */
const STEP = 0.01;

interface Loop {
  param: AudioParam;
  now: number;
}
interface Drums {
  bpm: number;
  next: number;
  count: number;
}
interface Voice {
  name: SoundName;
  node: AudioBufferSourceNode;
  gain: GainNode;
  from: number;
  until: number;
}
interface Bus {
  loops: Record<LoopName, Loop>;
  effects: AudioNode;
  ambience: AudioNode;
  drums: Drums;
}

/** The value it goes to, most of the way in `seconds`. */
const glide = (param: AudioParam, value: number, at: number, seconds: number): void => {
  param.setTargetAtTime(value, at, seconds / 3);
};

export class Mixer {
  private readonly buffers: Record<SoundName, AudioBuffer>;
  private readonly buses: Record<VolumeName, GainNode>;
  private readonly duck: GainNode;
  private readonly gate: GainNode;
  private readonly sides: Record<Curva, Bus>;
  private voices: Voice[] = [];
  /** The referee has one whistle. */
  private whistle: { voice: Voice; free: number } | null = null;

  constructor(
    private readonly ctx: BaseAudioContext,
    samples: Samples,
    private readonly cfg: AudioConfig,
    out: AudioNode = ctx.destination,
  ) {
    this.buffers = Object.fromEntries(
      Object.entries(samples).map(([name, data]) => {
        const buffer = ctx.createBuffer(1, data.length, cfg.timbre.rate);
        buffer.getChannelData(0).set(data);
        return [name, buffer];
      }),
    ) as Record<SoundName, AudioBuffer>;
    const gain = (to: AudioNode, value = 1): GainNode => {
      const node = ctx.createGain();
      node.gain.value = value;
      node.connect(to);
      return node;
    };
    this.gate = gain(out);
    const limiter = ctx.createDynamicsCompressor();
    for (const [name, value] of Object.entries(cfg.limiter)) limiter[name as keyof AudioConfig['limiter']].value = value;
    limiter.connect(this.gate);
    const general = gain(limiter);
    this.buses = { general, effects: gain(general), ambience: gain(general) };
    this.duck = gain(this.buses.ambience);
    const side = (c: Curva): Bus => {
      const pan = (to: AudioNode): AudioNode => {
        const node = ctx.createStereoPanner();
        node.pan.value = c === 'ours' ? -cfg.pan : cfg.pan;
        node.connect(to);
        return node;
      };
      const [effects, ambience] = [pan(this.buses.effects), pan(this.duck)];
      const loop = (name: LoopName): Loop => {
        const node = ctx.createBufferSource();
        const buffer = this.buffers[name];
        node.buffer = buffer;
        node.loop = true;
        const level = gain(name === 'roar' ? effects : ambience, 0);
        node.connect(level);
        if (c === 'theirs') node.playbackRate.value = cfg.crowd.second;
        node.start(0, c === 'theirs' ? buffer.duration / 2 : 0);
        return { param: level.gain, now: 0 };
      };
      return { effects, ambience, drums: { bpm: 0, next: 0, count: 0 }, loops: { crowd: loop('crowd'), roar: loop('roar'), whistles: loop('whistles') } };
    };
    this.sides = { ours: side('ours'), theirs: side('theirs') };
  }

  setVolumes(volumes: Volumes, seconds = 0.05): void {
    for (const name of Object.keys(this.buses) as VolumeName[]) {
      glide(this.buses[name].gain, volumes[name] / 100, this.ctx.currentTime, seconds);
    }
  }

  /** Lets the sound out, or not. */
  open(on: boolean, seconds: number): void {
    const { gain } = this.gate;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    glide(gain, on ? 1 : 0, now, seconds);
    if (!on) return;
    // After a pause the drums take the beat again from the people who jump: what was ready for before is dropped.
    for (const v of this.voices) if (v.name === 'drum' && v.from > now) this.cut(v);
    for (const c of CURVE) this.sides[c].drums.bpm = 0;
  }

  /** What there is to hear now: called for every picture. */
  play(hearing: Hearing): void {
    for (const c of CURVE) {
      const bus = this.sides[c];
      for (const name of LOOPS) this.level(bus.loops[name], name, hearing[c][name]);
      this.beat(bus, hearing[c]);
    }
    for (const sound of hearing.sounds) this.start(sound);
  }

  /** Everybody goes home: the crowds fade, what has started ends by itself. */
  rest(seconds: number): void {
    for (const c of CURVE) {
      const { loops, drums } = this.sides[c];
      for (const name of LOOPS) {
        glide(loops[name].param, 0, this.ctx.currentTime, seconds);
        loops[name].now = 0;
      }
      drums.bpm = 0;
    }
  }

  /** Silence at once: nothing of before is left for the next time. */
  hush(): void {
    const now = this.ctx.currentTime;
    for (const v of this.voices) {
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setValueAtTime(0, now);
      v.node.stop(now);
    }
    this.voices = [];
    this.whistle = null;
    for (const c of CURVE) {
      const { loops, drums } = this.sides[c];
      for (const name of LOOPS) {
        loops[name].param.cancelScheduledValues(now);
        loops[name].param.setValueAtTime(0, now);
        loops[name].now = 0;
      }
      drums.bpm = 0;
    }
    this.duck.gain.cancelScheduledValues(now);
    this.duck.gain.setValueAtTime(1, now);
  }

  private level(loop: Loop, name: LoopName, value: number): void {
    if (Math.abs(value - loop.now) < STEP && (value !== 0 || loop.now === 0)) return;
    const { rise, fall } = this.cfg.crowd;
    glide(loop.param, value * this.cfg.gains[name], this.ctx.currentTime, value > loop.now ? rise : fall);
    loop.now = value;
  }

  /** The beats of a sector, prepared a moment before: they stay in time whatever the pictures do. */
  private beat({ drums, ambience }: Bus, { bpm, phase, crowd }: Levels): void {
    const now = this.ctx.currentTime;
    if (bpm !== drums.bpm) {
      Object.assign(drums, { bpm, count: 0, next: bpm > 0 ? now + (((1 - phase) % 1) * 60) / bpm : 0 });
    }
    if (bpm === 0) return;
    const { accents, ahead } = this.cfg.drum;
    for (; drums.next < now + ahead; drums.next += 60 / bpm, drums.count++) {
      // Late for a beat (the machine was busy): that one is lost, not played after.
      if (drums.next < now - 0.02) continue;
      const strength = (accents[drums.count % accents.length] as number) * Math.min(1, crowd);
      this.voice('drum', ambience, Math.max(now, drums.next), this.cfg.gains.drum * strength);
    }
  }

  start(sound: Sound): void {
    if (sound.what === 'referee') this.referee(sound.blows, sound.why === 'start');
    else this.voice('gasp', this.sides[sound.from].effects, this.ctx.currentTime, this.cfg.gains.gasp * sound.strength);
  }

  /** A single sound, if there is room for it. */
  private voice(name: SoundName, to: AudioNode, at: number, gain: number, until = at + this.buffers[name].duration): Voice | null {
    const { ctx } = this;
    this.voices = this.voices.filter((v) => v.until > ctx.currentTime);
    const room = this.cfg.maxVoices - (name === 'referee' ? 0 : REFEREE);
    if (gain <= 0 || this.voices.length >= room) return null;
    const node = ctx.createBufferSource();
    node.buffer = this.buffers[name];
    const level = ctx.createGain();
    level.gain.value = gain;
    node.connect(level);
    level.connect(to);
    node.onended = () => level.disconnect();
    node.start(at);
    const voice = { name, node, gain: level, from: at, until };
    this.voices.push(voice);
    return voice;
  }

  /** @param waits it is heard all the same, as soon as the whistle is free: a period starts */
  private referee(blows: readonly number[], waits: boolean): void {
    const { referee, gains, duck, timbre } = this.cfg;
    const { attack, release, bend } = timbre.referee;
    const series = blows.length > 1;
    let now = this.ctx.currentTime;
    if (this.whistle && now < this.whistle.free) {
      // Still blowing, or just done with a series: one more blow would tell something else.
      if (series) this.cut(this.whistle.voice);
      else if (waits) now = this.whistle.free;
      else return;
    }
    const end = now + blows.reduce((sum, seconds) => sum + seconds, 0) + (blows.length - 1) * referee.gap;
    const voice = this.voice('referee', this.buses.effects, now, gains.referee, end);
    if (!voice) return;
    const { gain } = voice.gain;
    const { playbackRate } = voice.node;
    voice.node.loop = true;
    let at = now;
    for (const seconds of blows) {
      const stop = at + seconds;
      gain.setValueAtTime(0, at);
      gain.linearRampToValueAtTime(gains.referee, at + attack);
      gain.setValueAtTime(gains.referee, stop - release);
      gain.linearRampToValueAtTime(0, stop);
      playbackRate.setValueAtTime(1 - bend, at);
      playbackRate.linearRampToValueAtTime(1, at + 3 * attack);
      playbackRate.setValueAtTime(1, stop - release);
      playbackRate.linearRampToValueAtTime(1 - bend, stop);
      at = stop + referee.gap;
    }
    voice.node.stop(end);
    this.whistle = { voice, free: end + (series ? referee.rest : 0) };
    this.duck.gain.cancelScheduledValues(now);
    glide(this.duck.gain, duck.to, now, duck.down);
    glide(this.duck.gain, 1, end, duck.up);
  }

  private cut(voice: Voice): void {
    const now = this.ctx.currentTime;
    const { cut } = this.cfg.fade;
    voice.gain.gain.cancelScheduledValues(now);
    glide(voice.gain.gain, 0, now, cut / 2);
    voice.until = now + cut;
    voice.node.stop(voice.until);
  }
}
