/**
 * The sound of the game in the browser: one audio context, made after the first gesture of the user (before it the
 * browsers do not allow any sound) and put to sleep whenever there is nothing to hear: pause, open menu, hidden tab,
 * sound off, match over. Without Web Audio, or if anything goes wrong, the game goes on in silence.
 */
import { PRESENTATION } from '@/data/presentation';
import { SOUND_NAMES, type SoundName } from '@/data/schemas/presentation';
import { checkHearing, checkStep } from './check';
import { Mixer, type Volumes } from './mixer';
import type { Hearing, Sound } from './score';
import { RECIPES, type Samples } from './synth';

const CHECK_EVERY = 40;
/** Milliseconds the making of the sounds goes on before it lets something else run. */
const SLICE = 5;

export class Speaker {
  private readonly cfg = PRESENTATION.audio;
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private samples: Samples | null = null;
  private making = false;
  private broken = false;
  private listening = false;
  private touched = false;
  private on = true;
  private volumes: Volumes = this.cfg.volumes;
  /** Somebody has something to play now. */
  private wanted = false;
  /** The match is over and its last sounds are fading. */
  private ending = false;
  /** What was sounding belongs to a moment that is gone: it must not come back. */
  private stale = false;
  private timer = 0;
  /** The referee has whistled, and the sounds were not ready. */
  private late: { sound: Sound; at: number } | null = null;

  /** Sound on or off, and the volumes of the settings. */
  set(on: boolean, volumes: Volumes): void {
    this.volumes = volumes;
    this.mixer?.setVolumes(volumes);
    if (on === this.on) return;
    this.on = on;
    this.refresh();
  }

  /** Computes the sounds, once, a little at a time. No sound comes out of it: it can be done before the first gesture. */
  prepare(): void {
    if (this.samples || this.making || this.broken) return;
    this.making = true;
    this.make().catch(() => (this.broken = true));
  }

  wake(): void {
    this.wanted = true;
    this.ending = false;
    this.refresh();
  }

  /** The match waits: the sound stops where it is, and goes on from there. */
  pause(): void {
    this.wanted = false;
    this.refresh();
  }

  /** The match is not followed any more: nothing is left of it. */
  leave(): void {
    this.wanted = false;
    this.stale = true;
    this.late = null;
    this.refresh(this.cfg.fade.leave);
  }

  /** The match is over: the last whistles are heard, the crowds go home. */
  finish(): void {
    if (!this.wanted || this.ending) return;
    this.ending = true;
    const { end } = this.cfg.fade;
    this.mixer?.rest(end);
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.leave(), end * 1000);
  }

  play(hearing: Hearing): void {
    if (!this.audible) return;
    if (!this.ctx) this.refresh();
    const now = performance.now();
    if (!this.mixer || this.ctx?.state !== 'running') {
      const sound = hearing.sounds.find((x) => x.what === 'referee');
      if (sound) this.late = { sound, at: now };
      return;
    }
    if (this.late && now - this.late.at < this.cfg.referee.late * 1000) this.mixer.start(this.late.sound);
    this.late = null;
    this.mixer.play(hearing);
  }

  /** Every sound one after the other. @param step told what is on, null at the end. Returns how to stop it. */
  check(step: (what: SoundName | null) => void): () => void {
    this.leave();
    this.wake();
    const { bpm } = PRESENTATION.stands;
    let seconds = 0;
    let last: SoundName | null = null;
    const stop = () => {
      window.clearInterval(id);
      this.leave();
    };
    const id = window.setInterval(() => {
      // The sounds are being made, or the browser is still waking up.
      if (!this.broken && this.audible && !(this.mixer && this.ctx?.state === 'running')) return;
      const what = checkStep(this.cfg, seconds);
      seconds += CHECK_EVERY / 1000;
      if (what !== last) step(what);
      if (what) this.play(checkHearing(this.cfg, bpm.support, what, what !== last));
      else stop();
      last = what;
    }, CHECK_EVERY);
    return stop;
  }

  private get audible(): boolean {
    return this.wanted && this.on && !this.broken && !document.hidden;
  }

  private refresh(seconds = this.cfg.fade.pause): void {
    // Anything that happens after the end only makes it shorter.
    if (this.ending) {
      this.wanted = this.ending = false;
      this.stale = true;
    }
    if (this.wanted) this.listen();
    window.clearTimeout(this.timer);
    if (this.audible) return this.wakeUp();
    // Off or hidden, while the match goes on: when it can be heard again it is somewhere else.
    if (this.wanted) this.stale = true;
    const { ctx, mixer } = this;
    if (!ctx || !mixer) return;
    mixer.open(false, seconds);
    this.timer = window.setTimeout(() => {
      this.clean();
      ctx.suspend().catch(() => undefined);
    }, seconds * 2000);
  }

  private clean(): void {
    if (this.stale) this.mixer?.hush();
    this.stale = false;
  }

  private wakeUp(): void {
    if (!this.samples) return this.prepare();
    try {
      if (!this.ctx) {
        if (!this.gesture) return;
        this.ctx = new AudioContext();
      }
      if (!this.mixer) {
        this.mixer = new Mixer(this.ctx, this.samples, this.cfg);
        this.mixer.setVolumes(this.volumes, 0.001);
      }
    } catch {
      this.broken = true;
      return;
    }
    this.clean();
    this.mixer.open(true, this.cfg.fade.pause);
    // Refused or interrupted by the system: the next gesture tries again.
    this.ctx.resume().catch(() => undefined);
  }

  private async make(): Promise<void> {
    const samples = {} as Samples;
    let from = performance.now();
    for (const name of SOUND_NAMES) {
      const recipe = RECIPES[name](this.cfg.timbre);
      for (let step = recipe.next(); ; step = recipe.next()) {
        if (step.done) {
          samples[name] = step.value;
          break;
        }
        if (performance.now() - from < SLICE) continue;
        await new Promise((resolve) => window.setTimeout(resolve));
        from = performance.now();
      }
    }
    this.samples = samples;
    if (this.audible) this.refresh();
  }

  /** The user has clicked, pressed or touched something since the game was opened. */
  private get gesture(): boolean {
    return navigator.userActivation?.hasBeenActive ?? this.touched;
  }

  private listen(): void {
    if (this.listening) return;
    this.listening = true;
    const touch = () => {
      this.touched = true;
      if (this.audible && this.ctx?.state !== 'running') this.wakeUp();
    };
    for (const event of ['pointerup', 'keydown']) window.addEventListener(event, touch, true);
    document.addEventListener('visibilitychange', () => this.refresh());
  }
}

export const speaker = new Speaker();
