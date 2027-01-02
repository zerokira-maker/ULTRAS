/** «Imprese» (sim/ventures): arrival, evenings, the plan of the adversary, the finale, what is left, and the balance of every story. */
import { describe, expect, it } from 'vitest';
import { addDays, diffDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import { initI18n } from '@/i18n';
import { VENTURE_TEXTS } from '@/i18n/ventures';
import { keysOf, VENTURE_OUTCOMES, VENTURE_PARAMS, ventureTextKeys, type VentureDef, type VentureOutcome } from '@/data/schemas/ventures';
import { followedGroups } from '@/sim/curva/queries';
import { allMatches } from '@/sim/football/state';
import { getProtagonist } from '@/sim/members/people';
import { getRivalry } from '@/sim/rivals/relations';
import { turnoutFor } from '@/sim/support';
import { ensureTripPlan } from '@/sim/trips/plan';
import { offerVenture } from '@/sim/ventures/arrival';
import { conclude } from '@/sim/ventures/consequences';
import { ventureParams } from '@/sim/ventures/rules';
import { venturePull } from '@/sim/ventures/relief';
import { venturesSystem } from '@/sim/ventures/system';
import { getVentures } from '@/sim/ventures/views';
import { send } from './clubHelpers';
import { answerPending, realData } from './helpers';
import { autumnWorld, data, nextDay, offered, play, won } from './venturesHelpers';

const SEEDS = 30;
const stories = data.ventures;
const story = (id: string): VentureDef => stories.find((v) => v.id === id)!;
const error = (key: string) => ({ ok: false, errorKey: `error.venture.${key}` });

describe.each(stories.map((v) => [v.id, v] as const))('%s', (_, def) => {
  it('random and method end it in every truth, and win as often as they should', () => {
    const rows: string[] = [];
    const wins = { random: 0, method: 0 };
    const seen = new Set<string>();
    for (const t of def.truths)
      for (const kind of ['random', 'method'] as const) {
        const tally: Record<string, number> = {};
        for (let s = 1; s <= SEEDS; s++) {
          const { outcome } = play(autumnWorld(s * 101), def, t.id, { kind });
          tally[outcome] = (tally[outcome] ?? 0) + 1;
          seen.add(outcome);
          if (won(outcome)) wins[kind] += 1;
        }
        rows.push(`${t.id.padEnd(14)} ${kind.padEnd(7)} ${VENTURE_OUTCOMES.map((o) => `${o} ${String(tally[o] ?? 0).padStart(2)}`).join('  ')}`);
      }
    const rate = (k: keyof typeof wins): number => Math.round((100 * wins[k]) / (SEEDS * def.truths.length));
    console.log(`${def.id}: random ${rate('random')}%, method ${rate('method')}%\n  ${rows.join('\n  ')}`);
    expect([...seen].sort()).toEqual([...VENTURE_OUTCOMES].sort());
    expect(rate('random')).toBeLessThanOrEqual(35);
    expect(rate('method')).toBeGreaterThanOrEqual(50);
    expect(rate('method')).toBeLessThanOrEqual(85);
  });

  it('three ways to win in every truth, each of them walked to a victory', () => {
    for (const t of def.truths) {
      const keys = keysOf(def, t.id).map((k) => k.id);
      const walked = keys.filter((key) => {
        for (let s = 1; s <= 25; s++) {
          const p = play(autumnWorld(s * 77), def, t.id, { kind: 'path', key });
          if (won(p.outcome) && p.keys.includes(key)) return true;
        }
        return false;
      });
      expect([t.id, walked]).toEqual([t.id, keys]);
      expect(keys.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('the same seed and the same choices give the same story', () => {
    const [a, b] = [0, 1].map(() => play(autumnWorld(5), def, def.truths[1]!.id, { kind: 'method' }).trace);
    expect(a).toBe(b);
  });

  it('every text is there in both languages, with the same params', () => {
    const flat = (tree: object, at = ''): [string, string][] =>
      Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[at + k, v] as [string, string]] : flat(v as object, `${at}${k}.`)));
    const params = (s = ''): string[] => [...new Set([...s.matchAll(/\{\s*(\w+)/g)].map((m) => m[1]!))].sort();
    const [it_, en] = (['it', 'en'] as const).map((l) => new Map(flat(VENTURE_TEXTS[l].venture[def.id] ?? {})));
    for (const key of ventureTextKeys(def)) expect([key, !!it_!.get(key), !!en!.get(key)]).toEqual([key, true, true]);
    expect([...en!.keys()].sort()).toEqual([...it_!.keys()].sort());
    for (const [key, s] of it_!) {
      expect([key, params(en!.get(key))]).toEqual([key, params(s)]);
      for (const p of params(s)) expect(VENTURE_PARAMS).toContain(p);
    }
  });
});

it('the texts of the screen are the same in both languages', () => {
  const keys = (tree: unknown, at = ''): string[] => (tree && typeof tree === 'object' ? Object.entries(tree).flatMap(([k, v]) => keys(v, `${at}.${k}`)) : [at]);
  const plain = (tree: unknown) => [...new Set(keys(tree).map((k) => k.replace(/_(one|many|other)$/, '')))].sort();
  expect(plain(VENTURE_TEXTS.en.ventureUi)).toEqual(plain(VENTURE_TEXTS.it.ventureUi));
});

describe('arrival', () => {
  it('the first within 30 days, one at a time, the next after the gap', () => {
    const ctx = autumnWorld(3);
    const start = ctx.world.date;
    venturesSystem.onDayStart!(ctx);
    for (let i = 0; i < 40 && !ctx.world.ventures!.active; i++) nextDay(ctx);
    const first = ctx.world.ventures!.active!;
    expect(diffDays(start, first.offeredOn)).toBeLessThanOrEqual(30);
    expect(ctx.world.inbox.at(-1)).toMatchObject({ id: `ventures-${first.id}-offer`, important: true });
    for (let i = 0; i < 10 && ctx.world.ventures!.active; i++) nextDay(ctx);
    expect(ctx.world.ventures!.done).toMatchObject([{ id: first.id, outcome: 'refused' }]);
    expect(ctx.world.date).toBe(addDays(first.offerUntil, 1));
    const refusedOn = ctx.world.date;
    for (let i = 0; i < 300 && !ctx.world.ventures!.active; i++) nextDay(ctx);
    const second = ctx.world.ventures!.active!;
    expect(diffDays(refusedOn, second.offeredOn)).toBeGreaterThanOrEqual(data.balance.ventures.arrival.gap);
    expect(second.id).not.toBe(first.id);
  });

  it('the stories tied to a match end on its day', () => {
    for (const def of stories.filter((v) => v.match)) {
      const ctx = autumnWorld(11);
      offered(ctx, def);
      const run = ctx.world.ventures!.active!;
      const match = [...allMatches(ctx.world)].find((l) => l.match.id === run.matchId)!.match;
      expect(run.endsOn).toBe(match.date);
      expect(def.match === 'derby' ? match.home : match.away).toBe(ctx.world.followedClubId);
      expect(diffDays(ctx.world.date, run.endsOn)).toBeGreaterThanOrEqual(data.balance.ventures.arrival.window.min);
    }
  });
});

describe('the weeks', () => {
  const def = stories[0]!;
  it('evenings are spent, unknown moves refused, one stop a week at most', () => {
    const ctx = autumnWorld(21);
    expect(send(ctx, 'acceptVenture')).toEqual(error('none'));
    offered(ctx, def);
    expect(send(ctx, 'ventureMove', { moveId: def.moves[0]!.id })).toEqual(error('stage'));
    expect(send(ctx, 'acceptVenture')).toEqual({ ok: true });
    const run = ctx.world.ventures!.active!;
    const { min, max } = data.balance.ventures.evenings;
    expect(run.evenings.total).toBeGreaterThanOrEqual(min);
    expect(run.evenings.total).toBeLessThanOrEqual(max);
    expect(send(ctx, 'ventureMove', { moveId: 'nothing' })).toEqual(error('unknown'));
    for (;;) {
      const move = getVentures(ctx.world, ctx.data).active!.moves.find((m) => !m.blocked);
      if (!move) break;
      expect(send(ctx, 'ventureMove', { moveId: move.id })).toEqual({ ok: true });
    }
    expect(run.evenings.left).toBeLessThan(2);
    ctx.interrupts.length = 0;
    for (let i = 0; i < 14; i++) nextDay(ctx);
    expect(ctx.interrupts.filter((i) => i.reason === 'deadline').length).toBeLessThanOrEqual(2);
  });

  it('who stands still sees the plan go on, and loses on the last day without a block', () => {
    for (const v of stories) {
      const ctx = autumnWorld(22);
      offered(ctx, v);
      send(ctx, 'acceptVenture');
      const run = ctx.world.ventures!.active!;
      for (let i = 0; i < 200 && run.stage === 'running'; i++) nextDay(ctx);
      expect([v.id, run.stage, run.plan.length, run.twisted]).toEqual([v.id, 'sacrifice', v.plan.length, true]);
      nextDay(ctx);
      expect(ctx.world.ventures!.active).toBeNull();
      expect(['saved', 'rout']).toContain(ctx.world.ventures!.done[0]!.outcome);
      expect(ctx.world.inbox.at(-1)!.id).toBe(`ventures-${v.id}-end`);
    }
  });

  it('seven moves to start with, and no param of a text is ever missing', () => {
    for (const v of stories) {
      const ctx = autumnWorld(23);
      offered(ctx, v);
      send(ctx, 'acceptVenture');
      const check = (x: unknown): void => {
        if (!x || typeof x !== 'object') return;
        if ('params' in x) expect(Object.values(x.params as object)).not.toContain(undefined);
        Object.values(x).forEach(check);
      };
      const view = getVentures(ctx.world, ctx.data).active!;
      check(view);
      expect(view.moves.filter((m) => !m.blocked).length).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('the finale and around it', () => {
  const atTheEnd = (id: string, seed = 41) => {
    const ctx = autumnWorld(seed);
    offered(ctx, story(id));
    send(ctx, 'acceptVenture');
    const run = ctx.world.ventures!.active!;
    for (let i = 0; i < 200 && run.stage === 'running'; i++) nextDay(ctx);
    return { ctx, run };
  };

  it('the match it leads to waits for it, and he goes there', () => {
    const { ctx, run } = atTheEnd('old-band');
    const first = { ok: false, errorKey: 'error.football.live.finaleFirst' };
    expect(getProtagonist(ctx.world).career.matchPlan[run.matchId!]).toBe(true);
    expect(send(ctx, 'startLiveMatch', { matchId: run.matchId! })).toEqual(first);
    send(ctx, 'ventureSacrifice', { optionId: story('old-band').sacrifice[0]!.id });
    expect(send(ctx, 'startLiveMatch', { matchId: run.matchId! })).toEqual(first);
    expect(send(ctx, 'dropVenture')).toEqual({ ok: true });
    expect(send(ctx, 'startLiveMatch', { matchId: run.matchId! })).toEqual({ ok: true });
  });

  it('a card that does not change hands is named all the same', () => {
    for (const v of stories) {
      const { ctx, run } = atTheEnd(v.id);
      const { options } = getVentures(ctx.world, data).active!.sacrifice!;
      expect(options.map((o) => [o.gives.length, o.loses.length])).toEqual(v.sacrifice.map((s) => [s.gives.length, s.loses.length]));
      const held = (c: string) => !!run.cards[c] && !run.cards[c]!.lost;
      expect(options.flatMap((o) => o.loses.map((l) => l.idle === null))).toEqual(v.sacrifice.flatMap((s) => s.loses.map(held)));
    }
  });

  it('with no cards at all there is a choice at every turn, and a move made again is worth less', () => {
    for (const v of stories) {
      const { ctx, run } = atTheEnd(v.id);
      run.cards = {};
      send(ctx, 'ventureSacrifice', { optionId: v.sacrifice[0]!.id });
      const f = run.finale!;
      f.minutes = 500;
      const open = v.finale.moves.find((m) => m.kind === 'open' && m.aim === 'push')!;
      const gains: number[] = [];
      while (ctx.world.ventures!.active && f.turn < 3) {
        expect(getVentures(ctx.world, data).active!.finale!.moves.filter((m) => !m.blocked).length).toBeGreaterThanOrEqual(4);
        const before = f.progress;
        expect(send(ctx, 'ventureFinaleMove', { moveId: open.id })).toEqual({ ok: true });
        gains.push((f.progress - before) / (f.log.at(-1)!.how === 'ok' ? 1 : data.balance.ventures.finale.failed));
      }
      expect(gains[1]).toBeLessThan(gains[0]!);
      expect(f.log.map((l) => l.again)).toEqual([undefined, true, true]);
    }
  });
});

it('a move gone wrong waits for another week, and fails with other words', () => {
  const def = stories[0]!;
  const ctx = autumnWorld(21);
  offered(ctx, def);
  send(ctx, 'acceptVenture');
  const run = ctx.world.ventures!.active!;
  const m = def.moves.find((x) => x.needs.length === 0 && !x.person && !x.money && (x.from ?? 1) === 1)!;
  // Nobody manages it: the alarm and the attributes are at their worst, and the lots that work are skipped.
  let fails = 0;
  for (let i = 0; i < 400 && fails < 2; i++) {
    run.evenings = { total: 4, left: 4 };
    run.moves[m.id] = { on: '2026-01-01', ok: false, tries: i };
    run.log = [];
    send(ctx, 'ventureMove', { moveId: m.id });
    if (run.moves[m.id]!.ok) continue;
    fails += 1;
    if (i > 0) expect(getVentures(ctx.world, data).active!.log[0]!.text.key).toMatch(/^ventureUi\.again\./);
    expect(send(ctx, 'ventureMove', { moveId: m.id })).toEqual(error('later'));
  }
  expect(fails).toBe(2);
});

it('nobody in a story goes by the first name of the protagonist, and no name comes twice in different people', async () => {
  const t = (await initI18n('it')).t;
  const ctx = autumnWorld(22);
  const me = getProtagonist(ctx.world);
  me.firstName = 'Fausto';
  me.gender = 'm';
  offered(ctx, story('old-band'));
  ctx.world.ventures!.active!.met = story('old-band').people.map((p) => p.id);
  const params = ventureParams(ctx.world, data, ctx.world.ventures!.active!);
  const said = t('venture.old-band.sacrifice.text', params);
  expect(said).not.toMatch(/Fausto|\u2060/);
  expect(said).toContain(params.alias!.toString().split('>')[1]);
  expect(t('venture.old-band.offer', params)).toContain('Fausto, hai due mesi');
  expect(getVentures(ctx.world, data).active!.people.map((p) => p.name)).not.toContain('Fausto Bellei');
  const who = new Map<string, Set<string>>();
  for (const v of stories) for (const p of v.people) who.set(p.name.split(' ')[0]!, (who.get(p.name.split(' ')[0]!) ?? new Set()).add(p.name));
  expect([...who.values()].filter((s) => s.size > 1).map((s) => [...s])).toEqual([]);
});

describe('what is left', () => {
  const end = (id: string, outcome: VentureOutcome, seed = 31) => {
    const ctx = autumnWorld(seed);
    offered(ctx, story(id));
    const run = ctx.world.ventures!.active!;
    conclude(ctx, story(id), run, outcome, true);
    return { ctx, run };
  };

  it('the old band is a group of the curva', () => {
    const before = followedGroups(autumnWorld(31).world).length;
    expect(followedGroups(end('old-band', 'triumph').ctx.world).length).toBe(Math.min(before + 1, data.balance.curva.lifecycle.maxGroups));
    expect(followedGroups(end('old-band', 'rout').ctx.world).length).toBe(before);
  });

  it('the tie with the others follows the outcome', () => {
    const type = (outcome: VentureOutcome) => {
      const { ctx, run } = end('their-banner', outcome);
      return getRivalry(ctx.world, data, ctx.world.followedClubId, run.rivalId!).type;
    };
    expect(type('triumph')).toBe('twinned');
    expect(['rival', 'hatred']).toContain(type('rout'));
    expect(end('their-banner', 'rout').ctx.world.banners!.thefts.at(-1)!.burnedOn).not.toBeNull();
  });

  it('Campo Nord lost: fewer people at home, for good', () => {
    const home = ({ world }: ReturnType<typeof autumnWorld>) =>
      turnoutFor(world, data, [...allMatches(world)].find((l) => l.match.home === world.followedClubId)!.match, 'home');
    expect(home(end('bulldozers', 'rout').ctx) / home(end('bulldozers', 'triumph').ctx)).toBeCloseTo(data.balance.ventures.lostGround);
  });

  it('the people gathered are in the plan of the trip; a ban closes the story', () => {
    const ctx = autumnWorld(31);
    offered(ctx, story('their-ground'));
    send(ctx, 'acceptVenture');
    const run = ctx.world.ventures!.active!;
    run.count = 100;
    ctx.setDate(addDays(run.endsOn, -8));
    venturesSystem.onDayStart!(ctx);
    expect(ctx.world.ventures!.crowd).toEqual({ matchId: run.matchId, people: run.goal });
    const withThem = ensureTripPlan(ctx, run.matchId!)!.participants;
    const plain = autumnWorld(31);
    plain.setDate(ctx.world.date);
    expect(withThem).toBeGreaterThan(ensureTripPlan(plain, run.matchId!)!.participants);
    ctx.world.matchdayPlans[run.matchId!]!.travel!.status = 'banned';
    nextDay(ctx);
    expect(ctx.world.ventures!.done).toMatchObject([{ id: 'their-ground', outcome: 'costly' }]);
  });

  it('a victory calls people, up to the ceiling of the season; no role is given', () => {
    const ctx = autumnWorld(32);
    const before = [...getProtagonist(ctx.world).roles];
    const { pull } = data.balance.ventures;
    expect(venturePull(ctx.world)).toBe(1);
    for (const expected of [pull.triumph, Math.min(pull.cap, 2 * pull.triumph), pull.cap]) {
      const state = ctx.world.ventures;
      offered(ctx, stories[0]!);
      Object.assign(ctx.world.ventures!, state && { pull: state.pull, pullSeason: state.pullSeason });
      conclude(ctx, stories[0]!, ctx.world.ventures!.active!, 'triumph', false);
      expect(venturePull(ctx.world)).toBeCloseTo(1 + expected);
    }
    expect(getProtagonist(ctx.world).roles).toEqual(before);
  });

  it('what older stories left is there at the start', () => {
    for (const v of stories)
      for (const l of v.legacy) {
        const ctx = autumnWorld(33);
        offered(ctx, v);
        const { matchId, rivalId } = ctx.world.ventures!.active!;
        ctx.world.ventures = { since: ctx.world.date, active: null, done: [{ id: l.venture, on: '2026-09-01', outcome: l.outcomes[0]!, truth: null, rivalId: null }] };
        const match = matchId ? [...allMatches(ctx.world)].find((x) => x.match.id === matchId)!.match : null;
        const run = offerVenture(ctx, v, { match, rivalId });
        send(ctx, 'acceptVenture');
        expect(run.log.map((x) => x.key)).toContain(`legacy.${l.id}`);
        if (l.card) expect(run.cards[l.card]).toBeDefined();
        if (l.alarm) expect(run.alarm).toBeGreaterThan(0);
      }
  });
});

it('a game that never answers goes on for 60 days', () => {
  const engine = GameEngine.newGame(7, realData());
  for (let i = 0; i < 90 && diffDays('2026-07-01', engine.world.date) < 60; i++) {
    answerPending(engine);
    engine.continue();
  }
  expect(diffDays('2026-07-01', engine.world.date)).toBeGreaterThanOrEqual(60);
  expect(engine.world.ventures!.done[0]?.outcome).toBe('refused');
});
