import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld } from '@/core/world';
import { PRESENTATION } from '@/data/presentation';
import { Stage, type Cue } from '@/render/director';
import { attackingRight, BOX, GOAL, MIDDLE, PITCH, shirts } from '@/render/pitch';
import { Show } from '@/render/show';
import { buildChronicle, type ChronicleLine } from '@/sim/football/chronicle';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import { simulateLiveMatch } from '@/sim/football/liveEngine';
import type { Side } from '@/sim/football/liveTypes';
import { getMatchStage, type MatchStageView } from '@/sim/football/stageView';
import { allMatches } from '@/sim/football/state';
import { lineMs, play, rateOf, StillPlayer, TextPlayer, type LinePlayer, type Speed } from '@/ui/screens/match/logic';
import { realData } from './helpers';

const data = realData();
const world = createWorld(7, data);
const pacing = data.balance.chronicle.pacing;
interface Match {
  view: MatchStageView;
  lines: ChronicleLine[];
}
const locs = [...allMatches(world)].filter((l) => l.kind === 'league');
const matchOf = (index: number, knockout = false): Match => {
  const setup = liveSetupFor(world, data, locs[index]!, true);
  const s = simulateLiveMatch(engineConfig(data), knockout ? { ...setup, knockout, drawWinner: null } : setup);
  const lines = buildChronicle(s.events, {
    matchId: s.matchId,
    followedSide: 'home',
    followedClubId: s.home.clubId,
    club: 'A',
    opponent: 'B',
    weather: { opening: 'cloudy', rain: false, cold: false, heat: false, wind: false },
    footballers: {},
    text: data.text,
    cfg: data.balance.chronicle,
  });
  return { view: getMatchStage(world, data, PRESENTATION.formations, s.matchId)!, lines };
};
const matches = Array.from({ length: 60 }, (_, i) => matchOf(i));
const stageOf = (m: Match) => new Stage(m.view, 'home', PRESENTATION, pacing);
const goalX = (side: Side) => (side === 'home' ? PITCH.length : 0);
/** Metres of the ball in one tick: a hard shot at full pace. */
const FASTEST = 3.9;
/** Ticks the picture of a chance stays after its text, at least. */
const TAIL = 12;
const name = (l: ChronicleLine) => `${l.family}.${l.variant}`;

/** Plays the lines on a stage, telling every tick. */
function watch(stage: Stage, lines: readonly ChronicleLine[], each: (l: ChronicleLine, cues: Cue[]) => void, end?: (l: ChronicleLine) => void): void {
  lines.forEach((l, i) => {
    stage.begin(l, lines[i + 1] ?? null);
    while (!stage.over) {
      stage.tick();
      each(l, stage.cues);
      stage.cues.length = 0;
    }
    end?.(l);
  });
}

describe('2D pitch: phrases', () => {
  it('every phrase of a shot, a goal or an attack has its staging, one for each variant', () => {
    const { shots, play: plays } = PRESENTATION.phrases;
    const count = (family: string) => data.text.variants[`chronicle.${family}`] ?? 0;
    for (const [family, list] of [...Object.entries(shots), ...Object.entries(plays)]) expect(`${family} ${list.length}`).toBe(`${family} ${count(family)}`);
    const told = Object.keys(data.text.variants)
      .filter((k) => k.startsWith('chronicle.'))
      .map((k) => k.replace(/^chronicle\./, ''))
      .filter((k) => /^(closed\.)?(shot|goal|attack|keyPass|corner|offside|shootoutKick)\./.test(k));
    expect(told.length).toBeGreaterThan(20);
    expect(told.filter((k) => !(k in shots) && !(k in plays))).toEqual([]);
  });
});

describe('2D pitch: what is seen', () => {
  /** Everything measured on many matches at once. */
  const seen = {
    body: 0,
    ball: { max: 0, where: [] as string[] },
    problems: new Map<string, number>(),
    shots: 0,
    goals: 0,
    ticks: 0,
    far: [] as number[],
  };
  const problem = (what: string) => seen.problems.set(what, (seen.problems.get(what) ?? 0) + 1);

  beforeAll(() => {
    for (const m of matches.slice(0, 30)) {
      const stage = stageOf(m);
      let cues: Cue[] = [];
      let wasIn: Side | null = null;
      let crossed: { y: number; z: number } | null = null;
      watch(
        stage,
        m.lines,
        (l, now) => {
          seen.ticks++;
          if (stage.t === 1) {
            cues = [];
            crossed = null;
            if (stage.written > stage.duration) problem(`too long ${name(l)}`);
            if (stage.duration - stage.revealAt < (l.weight >= 2 ? TAIL : 1)) problem(`late text ${name(l)}`);
          }
          cues.push(...now);
          const { ball } = stage;
          const cut = now.some((c) => c.kind === 'cut') || (stage.t === 1 && l.eventKind === 'periodStart');
          if (!cut) {
            for (const b of stage.all) {
              const d = Math.hypot(b.x - b.px, b.y - b.py);
              seen.body = Math.max(seen.body, d);
              if (![b.x, b.y, b.face].every(Number.isFinite)) problem(`not a number ${name(l)}`);
            }
            const d = Math.hypot(ball.x - ball.px, ball.y - ball.py);
            seen.ball.max = Math.max(seen.ball.max, d);
            if (d > FASTEST) seen.ball.where.push(`${d.toFixed(2)} ${name(l)} t${stage.t}/${stage.duration}`);
          }
          for (const c of now) if (c.kind === 'strike' && l.side) seen.far.push(Math.hypot(ball.px - goalX(l.side), ball.py - MIDDLE));
          if (l.side && !crossed && (l.eventKind === 'shot' || l.eventKind === 'goal')) {
            const inside = (x: number) => (l.side === 'home' ? x < PITCH.length : x > 0);
            if (inside(ball.px) && !inside(ball.x)) crossed = { y: ball.y, z: ball.z };
          }
          // Into the box they attack only for a reason told by the match.
          const deep = (side: Side) => Math.abs(ball.x - goalX(side)) < BOX.depth - 1 && Math.abs(ball.y - MIDDLE) < BOX.half - 1;
          const holder = stage.poss;
          const isIn = holder && deep(holder) ? holder : null;
          // A ball lost on the edge of it, and picked up by who defends, does not count.
          const lost = l.eventKind === 'possession' && l.side !== holder;
          if (isIn && isIn !== wasIn && !lost && (l.kind === 'colour' || l.eventKind === 'crowd' || l.eventKind === 'possession')) problem(`in the box ${name(l)}`);
          wasIn = isIn;
        },
        (l) => {
          const { ball, owner } = stage;
          // The first touch of a long ball may still be a few steps away.
          const settled = owner ? Math.hypot(ball.x - owner.x, ball.y - owner.y) < 4 : stage.dead || ball.mode === 'dead' || stage.mode === 'break';
          if (!settled) problem(`ball left alone ${name(l)} ${ball.mode} ${owner ? Math.hypot(ball.x - owner.x, ball.y - owner.y).toFixed(1) : ''}`);
          if (ball.x < -0.5 || ball.x > PITCH.length + 0.5 || ball.y < -0.5 || ball.y > PITCH.width + 0.5) problem(`ball outside ${name(l)}`);
          if (!l.shot || !l.side) return;
          seen.shots++;
          const kinds = cues.map((c) => c.kind);
          // Against the frame the ball is on the line, not over it.
          const frame = l.eventKind === 'goal' ? 0 : 0.4;
          const between = crossed && Math.abs(crossed.y - MIDDLE) < GOAL.half - frame && crossed.z < GOAL.height - frame;
          const goal = cues.find((c) => c.kind === 'goal');
          if (l.eventKind === 'goal') {
            seen.goals++;
            if (goal?.kind !== 'goal' || goal.side !== l.side) problem(`goal not given ${name(l)}`);
            if (!between) problem(`goal without the ball in the net ${name(l)}`);
          } else {
            if (goal || between) problem(`in the net but no goal ${name(l)}`);
            const expected = { off: 'miss', blocked: 'block', saved: 'save', woodwork: 'woodwork' }[l.shot.outcome as string];
            if (expected && !kinds.includes(expected as Cue['kind'])) problem(`${expected} not shown ${name(l)}`);
            const wood = cues.find((c) => c.kind === 'woodwork');
            if (l.shot.part && (wood?.kind !== 'woodwork' || wood.part !== l.shot.part)) problem(`wrong part of the frame ${name(l)}`);
          }
        },
      );
    }
    // More than 400,000 ticks: several seconds on a slow machine.
  }, 120_000);

  it('text, picture and result tell the same thing, in time, and the ball is always somebody’s', () => {
    expect(seen.shots).toBeGreaterThan(300);
    expect(seen.goals).toBeGreaterThan(30);
    expect(Object.fromEntries(seen.problems)).toEqual({});
  });

  it('nobody jumps across the pitch', () => {
    expect(seen.body).toBeLessThan(1);
    expect(seen.ball.where).toEqual([]);
  });

  it('shots start from where a shot is taken', () => {
    const far = seen.far.sort((a, b) => a - b);
    expect(far[Math.floor(far.length / 2)]).toBeLessThan(18);
    expect(far[Math.floor(far.length * 0.95)]).toBeLessThan(32);
  });

  it('in the shoot-out both sides kick at the same goal, with the right goalkeeper in it', () => {
    let kicks = 0;
    for (let i = 0; i < 200 && kicks < 20; i++) {
      const m = matchOf(i, true);
      if (!m.lines.some((l) => l.eventKind === 'shootoutKick')) continue;
      const stage = stageOf(m);
      watch(stage, m.lines, (l, cues) => {
        if (l.eventKind !== 'shootoutKick' || !cues.some((c) => c.kind === 'strike')) return;
        kicks++;
        expect(stage.ball.px).toBeGreaterThan(90);
        const keeper = stage.keeper(l.side === 'home' ? 'away' : 'home');
        expect(keeper.x).toBeGreaterThan(100);
        expect(Math.hypot(stage.keeper(l.side!).x - PITCH.length, stage.keeper(l.side!).y - MIDDLE)).toBeGreaterThan(10);
      });
    }
    expect(kicks).toBeGreaterThanOrEqual(20);
  }, 60_000);

  it('a sending-off leaves the side a man down', () => {
    const m = matches.find((x) => x.lines.some((l) => l.tab?.type === 'card' && l.tab.color !== 'yellow'))!;
    const stage = stageOf(m);
    const off = m.lines.filter((l) => l.tab?.type === 'card' && l.tab.color !== 'yellow');
    watch(stage, m.lines, () => undefined);
    for (const side of ['home', 'away'] as const)
      expect(stage.sides[side].filter((b) => b.on)).toHaveLength(11 - off.filter((l) => l.side === side).length);
  });
});

describe('2D pitch: single scenes', () => {
  const m = matches[0]!;
  /** A line of its own, made from the ones of the match. */
  const line = (over: Partial<ChronicleLine>): ChronicleLine => ({ ...m.lines.find((l) => l.eventKind === 'possession')!, ...over });
  const kickOff = m.lines.slice(0, 2);
  const show = () => {
    const s = new Show(m.view, 'home', PRESENTATION, pacing, { still: false, effects: 1 });
    s.resume(kickOff);
    return s;
  };
  const shotLine = (family: string, variant: number, side: Side, shot: ChronicleLine['shot']) =>
    line({ id: `x.${family}`, seq: 900 + variant, eventKind: shot!.outcome === 'goal' ? 'goal' : 'shot', family, variant, side, weight: 2, shot: shot!, footballerId: null });

  it('a goalkeeper sent off is replaced by a team-mate: nobody invisible makes the saves', () => {
    const s = show();
    const keeper = Object.entries(m.view.away.people).find(([, p]) => p.slot === 0)?.[0];
    const was = s.stage.keeper('away');
    if (keeper) expect(s.stage.who('away', keeper)).toBe(was);
    s.stage.sendOff(was);
    const now = s.stage.keeper('away');
    expect(now).not.toBe(was);
    expect(now.on).toBe(true);
    expect(s.stage.sides.away.map((b) => b.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(s.stage.sides.away.filter((b) => b.on)).toHaveLength(10);
    s.resume([...kickOff, shotLine('shot.saved.own', 1, 'home', { outcome: 'saved', penalty: false })]);
    expect(s.stage.keeper('away').on).toBe(true);
  });

  it('a penalty that does not go in: who shoots despairs, who defends rejoices; in play the frame leaves everybody breathless', () => {
    const moods = (family: string, variant: number, shot: ChronicleLine['shot']) => {
      const s = show();
      s.begin(shotLine(family, variant, 'away', shot), null);
      s.toReveal();
      while (!s.over && s.stands.theirs.mood === 'usual') s.tick();
      return [s.stands.ours.mood, s.stands.theirs.mood];
    };
    expect(moods('shot.penalty.woodwork.post.rival', 3, { outcome: 'woodwork', penalty: true, part: 'post' })).toEqual(['joy', 'gasp']);
    expect(moods('shot.penalty.woodwork.bar.rival', 3, { outcome: 'woodwork', penalty: true, part: 'bar' })).toEqual(['joy', 'gasp']);
    expect(moods('shot.penalty.saved.rival', 3, { outcome: 'saved', penalty: true })).toEqual(['joy', 'gasp']);
    expect(moods('shot.woodwork.post.rival', 1, { outcome: 'woodwork', penalty: false, part: 'post' })).toEqual(['gasp', 'gasp']);
  });

  it('a phrase that says low, along the ground or down the middle is staged that way', () => {
    const { shots } = PRESENTATION.phrases;
    for (const side of ['home', 'away'] as const) {
      for (const [family, list] of Object.entries(shots)) {
        list.forEach((p, i) => {
          if (family.startsWith('goal.ownGoal') || !(p.low || p.end === 'low' || p.post === 'centre')) return;
          const s = show();
          const outcome = family.startsWith('goal') ? 'goal' : family.includes('saved') ? 'saved' : family.includes('off') ? 'off' : family.includes('blocked') ? 'blocked' : 'woodwork';
          const part = family.includes('.bar.') ? 'bar' : family.includes('.angle.') ? 'angle' : 'post';
          s.begin(shotLine(family, i + 1, side, { outcome, penalty: family.includes('penalty'), ...(outcome === 'woodwork' ? { part } : {}) }), null);
          while (s.t < s.stage.revealAt) s.tick();
          const { ball } = s.stage;
          if (p.post === 'centre') expect(Math.abs(ball.y - MIDDLE), `${family} ${i + 1}`).toBeLessThan(0.5);
          else if (outcome !== 'blocked') expect(ball.z, `${family} ${i + 1}`).toBeLessThan(0.5);
        });
      }
    }
  });
});

describe('2D pitch: one clock', () => {
  const place = (stage: Stage) => [stage.ball, ...stage.all].map((p) => `${p.x.toFixed(6)},${p.y.toFixed(6)}`).join(' ');

  /** What the match screen does: frames of `hz`, lines handed over minute by minute. */
  function screen(m: Match, hz: number, speed: Speed, pauseAt = -1): { places: string[]; told: string[]; seconds: number } {
    const show = new Show(m.view, 'home', PRESENTATION, pacing, { still: false, effects: 1 });
    const places: string[] = [];
    const told: string[] = [];
    show.onCue = (c) => {
      if (c.kind !== 'reveal') return;
      told.push(c.line.id);
      places.push(place(show.stage));
    };
    const total = m.lines.length;
    let at = 0;
    const next = () => {
      const line = m.lines[at];
      if (!line) return null;
      const after = m.lines[at + 1];
      at++;
      return [line, after && after.minute === line.minute ? after : null] as const;
    };
    let budget = 0;
    let frames = 0;
    while (!(at === total && show.over)) {
      frames++;
      if (frames === pauseAt) budget = 0;
      budget = play(show, budget + 1 / hz, (l) => rateOf(pacing, l, speed), next);
    }
    return { places, told, seconds: frames / hz };
  }

  it('the match looks the same at any frame rate and speed, with a pause, and each text appears once', () => {
    const m = matches[3]!;
    const base = screen(m, 60, '1');
    expect(base.told).toEqual(m.lines.map((l) => l.id));
    for (const other of [screen(m, 30, '1'), screen(m, 144, '4'), screen(m, 60, 'chances'), screen(m, 60, '2', 700)]) {
      expect(other.told).toEqual(base.told);
      expect(other.places).toEqual(base.places);
    }
  }, 60_000);

  it('opened again half way, the match goes on from the same picture', () => {
    const m = matches.find((x) => x.lines.some((l) => l.tab?.type === 'card' && l.tab.color !== 'yellow'))!;
    const whole = stageOf(m);
    const cut = Math.floor(m.lines.length * 0.8);
    watch(whole, m.lines.slice(0, cut), () => undefined);
    const show = new Show(m.view, 'home', PRESENTATION, pacing, { still: false, effects: 1 });
    show.resume(m.lines.slice(0, cut));
    expect(place(show.stage)).toBe(place(whole));
  });

  it('the text alone and the still pictures last as long as the pitch', () => {
    const m = matches[5]!;
    const lines = m.lines.slice(0, 40);
    const ticks = (player: LinePlayer) => {
      let n = 0;
      const told: string[] = [];
      player.onCue = (c) => c.kind === 'reveal' && told.push(c.line.id);
      lines.forEach((l, i) => {
        player.begin(l, lines[i + 1] ?? null);
        while (!player.over) {
          player.tick();
          n++;
        }
      });
      expect(told).toEqual(lines.map((l) => l.id));
      return n;
    };
    const show = () => new Show(m.view, 'home', PRESENTATION, pacing, { still: false, effects: 1 });
    const pitch = ticks(show());
    expect(ticks(new TextPlayer(pacing))).toBe(pitch);
    expect(ticks(new StillPlayer(show()))).toBe(pitch);
  });

  it('a match lasts about four minutes at 1x, two at 2x, one at 4x; the chances always at 1x', () => {
    const lines = matches.flatMap((m) => m.lines);
    const minutes = (speed: Speed) => lines.reduce((ms, l) => ms + lineMs(pacing, l, speed), 0) / matches.length / 60_000;
    expect(minutes('1')).toBeGreaterThan(3.5);
    expect(minutes('1')).toBeLessThan(5);
    expect(minutes('2')).toBeGreaterThan(1.7);
    expect(minutes('2')).toBeLessThan(2.6);
    expect(minutes('4')).toBeGreaterThan(0.8);
    expect(minutes('4')).toBeLessThan(1.4);
    expect(minutes('chances')).toBeLessThan(minutes('2'));
    for (const l of lines.filter((x) => x.shot || x.eventKind === 'keyPass')) expect(rateOf(pacing, l, 'chances')).toBe(1);
  });
});

describe('2D pitch: ends and shirts', () => {
  it('the followed club attacks to the right, and the sides change ends after each half', () => {
    for (const followed of ['home', 'away'] as const) {
      const rival = followed === 'home' ? 'away' : 'home';
      for (const p of ['pre', 'H1', 'HT', 'ET1', 'ETHT'] as const) expect(attackingRight(p, followed)).toBe(followed);
      for (const p of ['H2', 'ETB', 'ET2', 'PENS', 'FT'] as const) expect(attackingRight(p, followed)).toBe(rival);
    }
  });

  it('gives the two sides shirts that can be told apart', () => {
    expect(shirts(['#1E71B8', '#000000'], ['#1B3A6B', '#A21C26']).away).toBe('#A21C26');
    expect(shirts(['#FFFFFF', '#000000'], ['#FFFFFF', '#EEEEEE']).away).toBe('#111111');
  });
});
