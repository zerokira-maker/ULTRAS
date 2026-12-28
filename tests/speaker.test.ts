import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRESENTATION } from '@/data/presentation';
import type { SoundName } from '@/data/schemas/presentation';
import { silence, type Hearing, type Sound } from '@/render/audio/score';
import { Speaker } from '@/render/audio/speaker';
import { FakeContext } from './fakeAudio';

const { audio } = PRESENTATION;
const FRAME = 16;

/** A context that sleeps and wakes up, and whose time goes on only while it is awake. */
class LiveContext extends FakeContext {
  static made: LiveContext[] = [];
  static refuse = false;
  static missing = false;
  state = 'suspended';
  constructor() {
    super();
    if (LiveContext.missing) throw new Error('no audio here');
    LiveContext.made.push(this);
  }
  async resume() {
    if (LiveContext.refuse) throw new Error('not allowed');
    this.state = 'running';
  }
  async suspend() {
    this.state = 'suspended';
  }
}

const page = { hidden: false, gesture: true, listeners: {} as Record<string, (() => void)[]> };
const listen = (name: string, f: () => void) => void (page.listeners[name] ??= []).push(f);
const fire = (name: string) => page.listeners[name]?.forEach((f) => f());

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(page, { hidden: false, gesture: true, listeners: {} });
  Object.assign(LiveContext, { made: [], refuse: false, missing: false });
  // Work takes time: every look at the clock finds it a little later, or the sounds would be ready at once.
  const clock = performance.now.bind(performance);
  let spent = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock() + (spent += 1.5));
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('addEventListener', listen);
  vi.stubGlobal('document', {
    get hidden() {
      return page.hidden;
    },
    addEventListener: listen,
  });
  vi.stubGlobal('navigator', {
    userActivation: {
      get hasBeenActive() {
        return page.gesture;
      },
    },
  });
  vi.stubGlobal('AudioContext', LiveContext);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const start: Sound = { what: 'referee', why: 'start', blows: audio.referee.blows.start };
const end: Sound = { what: 'referee', why: 'fullTime', blows: audio.referee.blows.fullTime };
const loud = () => ({ ...silence(), crowd: 1 });
const context = () => LiveContext.made[0]!;
/** Single sounds started so far. */
const singles = () => context().sources.slice(6);

/** Time goes by, with the match asking for its sounds at every picture (`sounds` only at the first one). */
async function run(speaker: Speaker, seconds: number, sounds: Sound[] = [], playing = true): Promise<void> {
  const left = [...sounds];
  for (let ms = 0; ms < seconds * 1000; ms += FRAME) {
    if (playing) {
      const hearing: Hearing = { ours: loud(), theirs: silence(), sounds: left.splice(0) };
      speaker.play(hearing);
    }
    await vi.advanceTimersByTimeAsync(FRAME);
    for (const c of LiveContext.made) if (c.state === 'running') c.currentTime += FRAME / 1000;
  }
}
const levels = () => context().sources.slice(0, 6).map((s) => s.out!.gain.target);

describe('speaker', () => {
  it('no audio before a gesture; then it starts, once', async () => {
    page.gesture = false;
    const speaker = new Speaker();
    speaker.wake();
    await run(speaker, 1, [start]);
    expect(LiveContext.made).toHaveLength(0);
    page.gesture = true;
    await run(speaker, 1);
    expect(context().state).toBe('running');
    expect(LiveContext.made).toHaveLength(1);
    // The whistle of a second before is gone.
    expect(singles()).toHaveLength(0);
  });

  it('the first whistle is heard also when the sounds are not ready yet, whatever the speed of the match', async () => {
    const speaker = new Speaker();
    speaker.wake();
    expect(LiveContext.made).toHaveLength(0);
    await run(speaker, 0.4, [start]);
    expect(singles()).toHaveLength(1);
    expect(singles()[0]!.loop).toBe(true);
  });

  it('a pause stops it where it is; off, hidden or away, what was sounding does not come back', async () => {
    const speaker = new Speaker();
    speaker.wake();
    await run(speaker, 0.5);
    await run(speaker, 0.1, [end]);
    speaker.pause();
    await run(speaker, 1, [], false);
    expect(context().state).toBe('suspended');
    speaker.wake();
    await run(speaker, 0.1);
    expect(context().state).toBe('running');
    // Still blowing, from where it was.
    expect(context().on(context().currentTime)).toHaveLength(1);

    const gone: [string, () => void, () => void][] = [
      ['off', () => speaker.set(false, audio.volumes), () => speaker.set(true, audio.volumes)],
      ['hidden', () => ((page.hidden = true), fire('visibilitychange')), () => ((page.hidden = false), fire('visibilitychange'))],
      ['away', () => speaker.leave(), () => speaker.wake()],
    ];
    for (const [name, out, back] of gone) {
      await run(speaker, 3, [end]);
      await run(speaker, 0.1, [end]);
      expect(context().on(context().currentTime), name).toHaveLength(1);
      out();
      const had = context().sources.length;
      await run(speaker, 1, [end]);
      expect(context().state, name).toBe('suspended');
      expect(context().sources.length, name).toBe(had);
      back();
      await run(speaker, 0.1);
      expect(context().state, name).toBe('running');
      expect(context().on(context().currentTime), name).toEqual([]);
    }
  });

  it('at the end of the match the last whistles are heard, the crowd fades, then it sleeps', async () => {
    const speaker = new Speaker();
    speaker.wake();
    await run(speaker, 0.5);
    await run(speaker, 0.05, [end]);
    expect(Math.max(...levels())).toBeGreaterThan(0);
    speaker.finish();
    await run(speaker, 1, [], false);
    expect(context().state).toBe('running');
    expect(context().on(context().currentTime)).toHaveLength(1);
    expect(levels()).toEqual([0, 0, 0, 0, 0, 0]);
    await run(speaker, audio.fade.end + 1, [], false);
    expect(context().state).toBe('suspended');
    // Nothing that happens later wakes it up.
    fire('visibilitychange');
    fire('keydown');
    await run(speaker, 1, [], false);
    expect(context().state).toBe('suspended');
  });

  it('anything that happens while the end fades only makes it shorter', async () => {
    for (const what of [(s: Speaker) => s.set(false, audio.volumes), () => fire('visibilitychange'), (s: Speaker) => s.leave()]) {
      LiveContext.made = [];
      const speaker = new Speaker();
      speaker.wake();
      await run(speaker, 0.5);
      speaker.finish();
      await run(speaker, 0.5, [], false);
      what(speaker);
      await run(speaker, 1, [], false);
      expect(context().state).toBe('suspended');
    }
  });

  it('left while the sounds are being made, it stays silent', async () => {
    const speaker = new Speaker();
    speaker.wake();
    speaker.leave();
    await run(speaker, 2, [], false);
    expect(LiveContext.made).toHaveLength(0);
    speaker.wake();
    await run(speaker, 0.2);
    expect(context().state).toBe('running');
  });

  it('two wake-ups and a way out in the same moment (StrictMode) leave it on, or off, as the last one says', async () => {
    const speaker = new Speaker();
    speaker.prepare();
    await run(speaker, 1, [], false);
    speaker.wake();
    speaker.leave();
    speaker.wake();
    await run(speaker, 1);
    expect(context().state).toBe('running');
    speaker.pause();
    speaker.wake();
    speaker.pause();
    await run(speaker, 1, [], false);
    expect(context().state).toBe('suspended');
  });

  it('a wake-up refused by the browser is tried again at the next gesture; without audio nothing breaks', async () => {
    LiveContext.refuse = true;
    const speaker = new Speaker();
    speaker.wake();
    await run(speaker, 0.5);
    expect(context().state).toBe('suspended');
    LiveContext.refuse = false;
    fire('pointerup');
    await run(speaker, 0.1);
    expect(context().state).toBe('running');

    LiveContext.missing = true;
    const mute = new Speaker();
    mute.wake();
    await run(mute, 1, [start]);
    mute.finish();
    mute.leave();
  });

  it('the check of the settings says every sound it plays, stops when told, and sleeps at the end', async () => {
    const speaker = new Speaker();
    const steps: (SoundName | null)[] = [];
    speaker.check((what) => steps.push(what));
    await run(speaker, audio.check.steps.reduce((n, s) => n + s.seconds, 0) + 2, [], false);
    expect(steps).toEqual([...audio.check.steps.map((s) => s.what), null]);
    expect(context().state).toBe('suspended');

    const stop = speaker.check((what) => steps.push(what));
    await run(speaker, 1, [], false);
    expect(context().state).toBe('running');
    stop();
    const had = steps.length;
    await run(speaker, 3, [], false);
    expect(context().state).toBe('suspended');
    expect(steps).toHaveLength(had);
  });
});
