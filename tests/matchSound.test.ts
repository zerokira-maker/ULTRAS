import { describe, expect, it } from 'vitest';
import { createWorld } from '@/core/world';
import { PRESENTATION } from '@/data/presentation';
import { MOODS, SOUND_NAMES, type SoundName } from '@/data/schemas/presentation';
import { checkHearing, checkStep } from '@/render/audio/check';
import { Mixer } from '@/render/audio/mixer';
import { CURVE, Score, silence, type Hearing, type Sound } from '@/render/audio/score';
import { bake, type Samples } from '@/render/audio/synth';
import type { Cue } from '@/render/director';
import { Show } from '@/render/show';
import { buildChronicle, type ChronicleLine } from '@/sim/football/chronicle';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import { simulateLiveMatch } from '@/sim/football/liveEngine';
import type { Side } from '@/sim/football/liveTypes';
import { getMatchStage, type MatchStageView } from '@/sim/football/stageView';
import { allMatches } from '@/sim/football/state';
import { play, rateOf, signOf, StillPlayer, type Speed } from '@/ui/screens/match/logic';
import { FakeContext } from './fakeAudio';
import { realData } from './helpers';

const data = realData();
const world = createWorld(7, data);
const pacing = data.balance.chronicle.pacing;
const { audio, stands: standsCfg } = PRESENTATION;
const locs = [...allMatches(world)].filter((l) => l.kind === 'league');

interface Match {
  view: MatchStageView;
  lines: ChronicleLine[];
  followed: Side;
}
const matchOf = (index: number, followed: Side, knockout = false): Match => {
  const setup = liveSetupFor(world, data, locs[index]!, true);
  const s = simulateLiveMatch(engineConfig(data), knockout ? { ...setup, knockout, drawWinner: null } : setup);
  const lines = buildChronicle(s.events, {
    matchId: s.matchId,
    followedSide: followed,
    followedClubId: s[followed].clubId,
    club: 'A',
    opponent: 'B',
    weather: { opening: 'cloudy', rain: false, cold: false, heat: false, wind: false },
    footballers: {},
    text: data.text,
    cfg: data.balance.chronicle,
  });
  return { view: getMatchStage(world, data, PRESENTATION.formations, s.matchId)!, lines, followed };
};
const matches = [...Array.from({ length: 24 }, (_, i) => matchOf(i, i % 2 ? 'away' : 'home')), ...Array.from({ length: 24 }, (_, i) => matchOf(i, 'home', true))];

/** With nobody in the sector of a side. */
const without = (m: Match, side: Side): Match => ({
  ...m,
  view: { ...m.view, [side]: { ...m.view[side], attendance: { people: 0, fill: 0 } } },
});

interface Heard {
  sound: Sound;
  line: ChronicleLine;
}
interface Moment {
  show: Show;
  score: Score;
  line: ChronicleLine;
  cues: Cue[];
  sounds: Sound[];
}

/** Plays a match as the match screen does, telling every step. */
function listen(m: Match, each?: (now: Moment) => void, how: { speed?: Speed; hz?: number; still?: boolean } = {}): Heard[] {
  const { speed = '1', hz = 60, still = false } = how;
  const show = new Show(m.view, m.followed, PRESENTATION, pacing, { still, effects: 1 });
  const score = new Score(audio, standsCfg, m.view, m.followed);
  const player = still ? new StillPlayer(show) : show;
  const heard: Heard[] = [];
  let cues: Cue[] = [];
  player.onCue = (cue, spot) => {
    cues.push(cue);
    score.take(cue, spot);
  };
  let at = 0;
  const next = () => {
    const line = m.lines[at];
    if (!line) return null;
    const after = m.lines[at + 1];
    at++;
    return [line, after && after.minute === line.minute ? after : null] as const;
  };
  let budget = 0;
  while (!(at === m.lines.length && player.over)) {
    budget = play(player, budget + 1 / hz, (l) => rateOf(pacing, l, speed), next, () => {
      score.tick(show.stage.danger, show.stage.attacking);
      const line = player.line as ChronicleLine;
      const sounds = [...score.sounds];
      for (const sound of sounds) heard.push({ sound, line });
      each?.({ show, score, line, cues, sounds });
      score.sounds.length = 0;
      cues = [];
    });
  }
  return heard;
}

const refereeOf = (heard: Heard[]) => heard.flatMap(({ sound, line }) => (sound.what === 'referee' ? [{ ...sound, line }] : []));

describe('match sound: the referee', () => {
  it('one whistle to start, two to end a period, three only at the end of the match', () => {
    let extra = 0;
    let shootouts = 0;
    // Every knock-out match that goes on after the ninety minutes, and a few of the others.
    const long = matches.slice(24).filter((m) => m.lines.filter((l) => l.eventKind === 'periodStart').length > 2);
    for (const m of [...matches.slice(0, 6), ...long]) {
      const referee = refereeOf(listen(m));
      const count = (n: number) => referee.filter((w) => w.blows.length === n);
      expect(count(3)).toHaveLength(1);
      expect(referee[referee.length - 1]!.blows).toHaveLength(3);
      const starts = m.lines.filter((l) => l.eventKind === 'periodStart').length;
      expect(referee.filter((w) => w.why === 'start').map((w) => w.blows.length)).toEqual(Array(starts).fill(1));
      const ends = m.lines.filter((l) => l.eventKind === 'periodEnd').length;
      const pens = m.lines.some((l) => l.period === 'PENS');
      // The last period ends with the match, unless it goes to penalties.
      expect(count(2)).toHaveLength(ends - (pens ? 0 : 1));
      if (starts > 2) extra++;
      if (pens) shootouts++;
      expect(referee.filter((w) => w.why === 'foul')).toHaveLength(m.lines.filter((l) => l.eventKind === 'foul').length);
      expect(referee.filter((w) => w.why === 'penalty')).toHaveLength(m.lines.filter((l) => l.eventKind === 'penaltyAwarded').length);
      expect(referee.filter((w) => w.why === 'offside')).toHaveLength(m.lines.filter((l) => l.eventKind === 'offside').length);
    }
    expect(extra).toBeGreaterThan(0);
    expect(shootouts).toBeGreaterThan(0);
  });
});

describe('match sound: what is heard is also seen', () => {
  it('every sound comes with its sign on the pitch, in the stands or in the text, in the same instant', () => {
    const seen: Partial<Record<SoundName | 'swell', number>> = {};
    const note = (what: SoundName | 'swell') => (seen[what] = (seen[what] ?? 0) + 1);
    // Every step of every match is looked at: an `expect` for each would take longer than the matches.
    const problems = new Set<string>();
    const must = (ok: boolean, what: string, line: ChronicleLine) => void (ok || problems.add(`${what}: ${line.family}.${line.variant}`));
    for (const m of [...matches.slice(0, 12), ...matches.slice(24, 28)]) {
      let told = '';
      const waiting = new Set<string>();
      listen(m, ({ show, score, line, cues, sounds }) => {
        for (const c of cues) if (c.kind === 'reveal') told = c.line.id;
        for (const id of waiting) {
          must(told === id, 'whistle without its text', line);
          waiting.delete(id);
        }
        const signs = cues.map(signOf).filter((s) => s !== null);
        for (const sound of sounds) {
          note(sound.what);
          if (sound.what === 'gasp') must(signs.some((s) => ['post', 'bar', 'angle'].includes(s.name)), 'gasp without a sign', line);
          // Fouls, cards, offsides and penalties are written over the pitch; periods in the text of the next step.
          else if (signs.length === 0) {
            must(['start', 'halfTime', 'fullTime'].includes(sound.why), 'whistle without a sign', line);
            waiting.add(line.id);
          }
        }
        for (const c of CURVE) {
          const [now, drawn] = [score[c], show.stands[c]];
          must(score.stands[c].mood === drawn.mood, 'another mood than the one drawn', line);
          must([now.crowd, now.roar, now.whistles].every((v) => v >= 0 && v <= 1.3), 'level out of range', line);
          if (now.roar > 0) {
            if (drawn.mood === 'joy') note('roar');
            else {
              note('swell');
              must(show.stage.danger > 0, 'roar without danger', line);
            }
          }
          if (now.whistles > 0) {
            note('whistles');
            must(drawn.mood === 'whistle' || drawn.mood === 'protest', 'whistles not drawn', line);
          }
          if (now.bpm > 0) {
            note('drum');
            must(drawn.bpm > 0 || drawn.mood === 'choreography', 'drums without a beat', line);
          }
        }
      });
    }
    expect([...problems]).toEqual([]);
    for (const what of ['referee', 'gasp', 'roar', 'swell', 'whistles', 'drum'] as const) expect(`${what} ${(seen[what] ?? 0) > 0}`).toBe(`${what} true`);
  });

  it('a goal: who scores roars, the others go quiet; the same in the shoot-out', () => {
    for (const m of matches.slice(0, 12)) {
      listen(m, ({ score, cues }) => {
        const goal = cues.find((c) => c.kind === 'goal');
        if (!goal || goal.kind !== 'goal') return;
        const [happy, sad] = goal.side === m.followed ? [score.ours, score.theirs] : [score.theirs, score.ours];
        expect(happy.roar).toBeGreaterThan(0.1);
        expect(sad.roar).toBe(0);
        expect(sad.crowd).toBeLessThan(0.25);
      });
    }
  });

  it('nothing comes from an empty sector: guests kept out, or our curva closed', () => {
    const loud = new Set<string>();
    const must = (ok: boolean, what: string) => void (ok || loud.add(what));
    for (const m of matches.slice(0, 6)) {
      const theirs = m.followed === 'home';
      const who = theirs ? 'theirs' : 'ours';
      const heard = listen(without(m, 'away'), ({ score }) => {
        const { crowd, roar, whistles, bpm } = score[who];
        must(crowd === 0 && roar === 0 && whistles === 0 && bpm === 0, `${who}, empty guests`);
      });
      expect(heard.some(({ sound }) => sound.what === 'gasp' && sound.from === who)).toBe(false);
      // The home ground has other stands: a murmur is left, no chants and no roar of a curva that is not there.
      listen(without(m, 'home'), ({ score }) => {
        const home = theirs ? score.ours : score.theirs;
        must(home.crowd <= audio.crowd.tribunes && home.roar < audio.crowd.tribunes, 'closed curva, too loud');
        must(home.bpm + home.whistles === 0, 'closed curva, drums or whistles');
      });
    }
    expect([...loud]).toEqual([]);
  });

  it('attendance decides how loud a sector is', () => {
    const m = matches[0]!;
    const at = (fill: number) => new Score(audio, standsCfg, { ...m.view, home: { ...m.view.home, attendance: { people: 100, fill } } }, 'home').ours.crowd;
    expect(at(0.2)).toBeGreaterThan(at(0.02));
    expect(at(1)).toBeGreaterThan(at(0.2) * 1.5);
  });
});

describe('match sound: the shot view', () => {
  const m = matches[0]!;
  const body = {} as Extract<Cue, { kind: 'save' }>['body'];
  const post = (part: 'post' | 'bar' | 'angle'): Cue => ({ kind: 'woodwork', side: 'home', part, x: 0, y: 0 });
  /** Roar of ours, after that many seconds. */
  const roar = (cue: Cue, close = true, seconds = 1 / 60) => {
    const score = new Score(audio, standsCfg, m.view, 'home');
    score.take(cue, false, close);
    for (let i = 0; i < Math.round(seconds * 60); i++) score.tick(0, 'home');
    return [score.ours.roar, score.theirs.roar] as const;
  };

  it('a save and the post bring a roar, the bar a slightly louder one, never as loud as a goal; then it dies away', () => {
    const [save] = roar({ kind: 'save', side: 'away', body });
    const [hit] = roar(post('post'));
    const [bar] = roar(post('bar'));
    const [goal] = roar({ kind: 'goal', side: 'home', x: 0, y: 0 });
    expect(save).toBeGreaterThan(0);
    expect(hit).toBeCloseTo(save);
    expect(bar).toBeGreaterThan(hit);
    expect(roar(post('angle'))[0]).toBeCloseTo(bar);
    expect(goal).toBeGreaterThan(bar);
    expect(roar(post('bar'))[1]).toBe(0);
    expect(roar(post('bar'), true, 1)[0]).toBeLessThan(bar);
    expect(roar(post('bar'), true, audio.crowd.near.seconds + 0.1)[0]).toBe(0);
  });

  it('on the pitch seen from above nothing changes', () => {
    expect(roar(post('bar'), false)[0]).toBe(0);
    expect(roar({ kind: 'save', side: 'away', body }, false)[0]).toBe(0);
  });
});

describe('match sound: the same match sounds the same', () => {
  const told = (heard: Heard[]) => heard.map(({ sound, line }) => `${line.id} ${JSON.stringify(sound)}`);
  it('at any speed and frame rate, on the pitch, with still pictures and with the chronicle alone', () => {
    for (const m of [matches[2]!, matches[27]!]) {
      const base = told(listen(m));
      expect(base.length).toBeGreaterThan(20);
      for (const how of [{ speed: '4', hz: 144 }, { speed: 'chances' }, { speed: '2', hz: 30 }, { still: true }] as const) expect(told(listen(m, undefined, how))).toEqual(base);
    }
  }, 60_000);
});

describe('match sound: the curva', () => {
  const m = matches[0]!;
  const lineOf = (patch: Partial<ChronicleLine>): ChronicleLine => ({ ...m.lines.find((l) => l.kind === 'event')!, side: undefined, shot: undefined, tab: undefined, ...patch }) as ChronicleLine;
  const after = (patch: Partial<ChronicleLine>, view = m.view) => {
    const score = new Score(audio, standsCfg, { ...view, home: { ...view.home, attendance: { people: 500, fill: 1 } } }, 'home');
    score.take({ kind: 'reveal', line: lineOf(patch) }, false);
    score.tick(0, 'home');
    return score.ours;
  };

  it('drums keep the time of the chant that is sung', () => {
    const chants = Object.entries(m.view.chants);
    const types = new Set(chants.map(([, c]) => c.type));
    expect(types.size).toBe(5);
    for (const [chantId, { type }] of chants) expect(after({ eventKind: 'curvaAction', family: 'curvaAction.chant.ok', chantId }).bpm).toBe({ against: 120, support: 112, protest: 100, historic: 96, memory: 72 }[type]);
    expect(after({ eventKind: 'curvaAction', family: 'curvaAction.choreography.ok' }, { ...m.view, choreography: 'mosaic' }).bpm).toBe(audio.drum.choreographyBpm);
  });

  it('it whistles in a protest and when the text says so, not whenever it is restless; in a silence it is silent', () => {
    expect(after({ eventKind: 'curvaAction', family: 'curvaAction.protest.ok' }).whistles).toBe(1);
    expect(after({ kind: 'colour', eventKind: null, family: 'curva.whistles', variant: 2 }).whistles).toBe(1);
    expect(after({ kind: 'colour', eventKind: null, family: 'curva.tension', variant: 1 }).whistles).toBe(0);
    expect(after({ kind: 'colour', eventKind: null, family: 'curva.tension', variant: 11 }).whistles).toBe(1);
    const quiet = after({ eventKind: 'curvaAction', family: 'curvaAction.silence.ok' });
    expect(quiet.whistles + quiet.roar + quiet.bpm).toBe(0);
    expect(quiet.crowd).toBeLessThan(0.05);
  });

  it('the home crowd whistles a red card or a penalty against it, not the yellow ones nor those of the others', () => {
    const cue = (c: Cue) => {
      const score = new Score(audio, standsCfg, m.view, 'home');
      score.take(c, false);
      score.tick(0, 'home');
      return [score.ours.whistles > 0, score.theirs.whistles > 0];
    };
    expect(cue({ kind: 'penalty', side: 'away' })).toEqual([true, false]);
    expect(cue({ kind: 'penalty', side: 'home' })).toEqual([false, false]);
    expect(cue({ kind: 'card', side: 'home', color: 'red' })).toEqual([true, false]);
    expect(cue({ kind: 'card', side: 'home', color: 'secondYellow' })).toEqual([true, false]);
    expect(cue({ kind: 'card', side: 'home', color: 'yellow' })).toEqual([false, false]);
    expect(cue({ kind: 'card', side: 'away', color: 'red' })).toEqual([false, false]);
  });

  it('every phrase that tells of our curva whistling or protesting is listed, and only those', async () => {
    const it_ = (await import('@/i18n/it.json')).default as unknown as { chronicle: Record<string, unknown> };
    const told: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (typeof node === 'string') {
        if (/fisch|curva,? protesta|in campo protestano .* in curva tutti|dalla curva viene giù di tutto|in curva non la prendono bene/i.test(node)) told.push(path);
      } else for (const [k, v] of Object.entries(node as object)) walk(v, path ? `${path}.${k}` : k);
    };
    const { closed: _, ...open } = it_.chronicle;
    walk(open, '');
    const others = [
      // The referee.
      ...['period.start.H1.v3', 'period.end.H1.v2', 'period.end.ET2.v3', 'foul.own.v4', 'penaltyAwarded.rival.v3', 'derby.start.v3'],
      // Silences: the whistles are over, or there are none.
      ...['goal.penalty.rival.v2', 'curva.silence.v12'],
    ];
    expect(told.filter((k) => !k.startsWith('curva.whistles.') && !others.includes(k)).sort()).toEqual([...standsCfg.whistled].sort());
    expect(Object.keys(audio.crowd.moods).sort()).toEqual([...MOODS].sort());
  });
});

/* --------------------------------------------------------------- the sounds */

const made = Object.fromEntries(SOUND_NAMES.map((name) => [name, bake(name, audio.timbre)])) as Samples;
const rate = audio.timbre.rate;
/** Strength of one frequency in a piece of sound. */
const tone = (x: Float32Array, hz: number): number => {
  const w = (2 * Math.PI * hz) / rate;
  const k = 2 * Math.cos(w);
  let [a, b] = [0, 0];
  for (const v of x) [a, b] = [v + k * a - b, a];
  return Math.sqrt(a * a + b * b - k * a * b) / x.length;
};
const loudest = (x: Float32Array, from: number, to: number, step: number): number => {
  let best = from;
  for (let hz = from; hz <= to; hz += step) if (tone(x, hz) > tone(x, best)) best = hz;
  return best;
};

describe('match sound: samples made in code', () => {
  it('are always the same, use the full scale and never go over it', () => {
    for (const name of SOUND_NAMES) {
      const x = made[name];
      expect(bake(name, audio.timbre)).toEqual(x);
      let [peak, sum] = [0, 0];
      for (const v of x) {
        peak = Math.max(peak, Math.abs(v));
        sum += v;
      }
      expect(`${name} ${peak.toFixed(3)}`).toBe(`${name} 1.000`);
      expect(Math.abs(sum / x.length)).toBeLessThan(0.02);
    }
  });

  it('loops have no seam, single sounds end in silence', () => {
    for (const name of ['crowd', 'roar', 'whistles', 'referee'] as const) {
      const x = made[name];
      let step = 0;
      for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i]! - x[i - 1]!));
      expect(Math.abs(x[0]! - x[x.length - 1]!)).toBeLessThanOrEqual(step);
    }
    for (const name of ['gasp', 'drum'] as const) expect(Math.abs(made[name][made[name].length - 1]!)).toBeLessThan(0.02);
  });

  it('a whistle is high, a drum is low, an "oooh" is in between', () => {
    const second = (x: Float32Array) => x.subarray(0, Math.min(x.length, rate / 2));
    expect(loudest(second(made.referee), 500, 6000, 10)).toBeGreaterThan(2700);
    expect(loudest(second(made.referee), 500, 6000, 10)).toBeLessThan(3300);
    expect(loudest(second(made.drum), 30, 1000, 5)).toBeLessThan(120);
    const ooh = loudest(second(made.gasp), 80, 4000, 10);
    expect(ooh).toBeGreaterThan(150);
    expect(ooh).toBeLessThan(900);
  });
});

/* ---------------------------------------------------------------- the mixer */

const nothing = (): { ours: ReturnType<typeof silence>; theirs: ReturnType<typeof silence>; sounds: Sound[] } => ({ ours: silence(), theirs: silence(), sounds: [] });
const blows = (why: keyof typeof audio.referee.blows): Sound => ({ what: 'referee', why, blows: audio.referee.blows[why] });
const desk = () => {
  const ctx = new FakeContext();
  const mixer = new Mixer(ctx as unknown as BaseAudioContext, made, audio);
  /** Runs for some seconds, asking the same thing at every picture. */
  const run = (seconds: number, hearing: Hearing = nothing()) => {
    for (const end = ctx.currentTime + seconds; ctx.currentTime < end; ctx.currentTime += 1 / 60) {
      mixer.play(hearing);
      hearing.sounds.length = 0;
    }
  };
  return { ctx, mixer, run };
};

describe('match sound: the mixer', () => {
  it('six loops for the crowds, and never more single sounds than allowed', () => {
    const { ctx, mixer } = desk();
    expect(ctx.sources).toHaveLength(6);
    const loud = { ...silence(), crowd: 1, bpm: 120 };
    let most = 0;
    for (let i = 0; i < 1200; i++) {
      ctx.currentTime += 1 / 60;
      mixer.play({ ours: loud, theirs: loud, sounds: [{ what: 'gasp', from: 'ours', strength: 1 }, blows('foul')] });
      most = Math.max(most, ctx.on(ctx.currentTime).length);
    }
    expect(ctx.sources.slice(0, 6).every((s) => s.loop)).toBe(true);
    expect(most).toBeLessThanOrEqual(audio.maxVoices);
    expect(most).toBeGreaterThan(3);
  });

  it('the referee has one whistle: two blows never sound like three, and the end of the match is always heard', () => {
    const { ctx, run } = desk();
    const whistles = () => ctx.sources.slice(6);
    run(0.8, { ...nothing(), sounds: [blows('halfTime')] });
    // At 4x the second half starts while the first is still being whistled off: it waits for its turn. A foul does not.
    run(0.1, { ...nothing(), sounds: [blows('foul')] });
    run(1.5, { ...nothing(), sounds: [blows('start')] });
    expect(whistles()).toHaveLength(2);
    const [series, start] = whistles();
    expect(start!.from - series!.to).toBeCloseTo(audio.referee.rest, 5);
    expect(audio.referee.rest).toBeGreaterThan(audio.referee.gap * 2);
    run(0.1, { ...nothing(), sounds: [blows('foul')] });
    expect(whistles()).toHaveLength(3);
    run(2, { ...nothing(), sounds: [blows('fullTime')] });
    expect(whistles()).toHaveLength(4);
    expect(whistles()[2]!.to).toBeLessThan(whistles()[3]!.from + 0.05);
  });

  it('drums are in time whatever the pictures do, and stop with the chant', () => {
    const { ctx, mixer } = desk();
    const chant = { ...silence(), crowd: 1, bpm: 112, phase: 0.5 };
    let frames = 0;
    while (ctx.currentTime < 8) {
      mixer.play({ ours: chant, theirs: silence(), sounds: [] });
      ctx.currentTime += frames++ % 7 ? 1 / 60 : 0.09;
    }
    const beats = ctx.sources.slice(6).map((s) => s.from);
    expect(beats[0]).toBeCloseTo(30 / 112, 5);
    beats.slice(1).forEach((b, i) => expect(b - beats[i]!).toBeCloseTo(60 / 112, 5));
    mixer.play(nothing());
    const had = ctx.sources.length;
    ctx.currentTime += 2;
    mixer.play(nothing());
    expect(ctx.sources).toHaveLength(had);
  });

  it('after a pause the drums take the beat again from the people, with no double hit', () => {
    const { ctx, mixer } = desk();
    const bpm = 60;
    const chant = (phase: number) => ({ ours: { ...silence(), crowd: 1, bpm, phase }, theirs: silence(), sounds: [] });
    let shown = 0;
    const run = (seconds: number) => {
      for (const end = ctx.currentTime + seconds; ctx.currentTime < end; ctx.currentTime += 1 / 60, shown += 1 / 60) mixer.play(chant(shown % 1));
    };
    run(2.9);
    // The sound goes on a little longer than the picture, then both wait.
    ctx.currentTime += 0.05;
    mixer.open(true, 0.05);
    run(3);
    const hits = ctx.sources.slice(6).filter((s) => s.to > s.from + 0.05).map((s) => s.from);
    const gaps = hits.slice(1).map((h, i) => h - hits[i]!);
    expect(Math.min(...gaps)).toBeGreaterThan(0.9);
    expect(Math.max(...gaps)).toBeLessThan(1.1);
  });

  it('nothing is left after a hush', () => {
    const { ctx, mixer, run } = desk();
    const loud = { ...silence(), crowd: 1, roar: 1, whistles: 1, bpm: 120 };
    run(1, { ours: loud, theirs: loud, sounds: [blows('fullTime'), { what: 'gasp', from: 'ours', strength: 1 }] });
    expect(ctx.on(ctx.currentTime).length).toBeGreaterThan(0);
    mixer.hush();
    expect(ctx.on(ctx.currentTime + 0.001)).toEqual([]);
    for (const s of ctx.sources) expect(s.out!.gain.target).toBe(0);
  });
});

describe('match sound: the check of the settings', () => {
  it('goes through every sound, then ends', () => {
    const steps: (SoundName | null)[] = [];
    for (let s = 0; s < 60; s += 0.05) {
      const what = checkStep(audio, s);
      if (steps[steps.length - 1] !== what) steps.push(what);
    }
    expect(steps[steps.length - 1]).toBeNull();
    expect([...steps.slice(0, -1)].sort()).toEqual([...SOUND_NAMES].sort());
    expect(checkHearing(audio, 112, 'referee', true).sounds).toHaveLength(1);
    expect(checkHearing(audio, 112, 'referee', false).sounds).toHaveLength(0);
    expect(checkHearing(audio, 112, 'drum', true).ours.bpm).toBe(112);
  });
});
