/** What keeps a long career alive (M10, block E): decisions that look back, a draw that does not repeat itself, a body that rests. */
import { describe, expect, it } from 'vitest';
import { addDays, DAYS_PER_YEAR, weekday } from '@/core/date';
import { initI18n, resources } from '@/i18n';
import enTexts from '@/i18n/en.json';
import itTexts from '@/i18n/it.json';
import { PAST_FACTS, PAST_WORDS, type Condition, type EventDef } from '@/data/schemas/events';
import { careerSystem } from '@/sim/career/system';
import { getProtagonist } from '@/sim/members/people';
import { evaluateCondition } from '@/sim/events/conditions';
import { eventDef, eventNeeds, fireEvent, prepareEvent, resolveDecision, runEventPass, runScheduled, triggerEvent } from '@/sim/events/engine';
import { pastEpisode, yearsHeld } from '@/sim/events/past';
import type { GameData } from '@/data';
import { as, ourMatches, setup, US } from './clubHelpers';
import { dataWithContent, realData, testContext, type TestContext } from './helpers';
import { storedRivalriesOf } from '@/sim/rivals/relations';
import { happened } from './pastHelpers';

const scope = { actors: {}, params: {} };
const holds = (ctx: TestContext, c: Condition): boolean => evaluateCondition(ctx, c, scope);

/** In the board of his group, on a day of the sixth season. */
function veteran(data?: GameData, role = 'board-member'): TestContext {
  const ctx = data ? setup(data) : setup(dataWithContent([]));
  as(ctx, role);
  return ctx;
}

describe('condition past', () => {
  it.each(PAST_FACTS)('%s: only once it has happened, and only that long ago', (fact) => {
    const ctx = veteran();
    expect(holds(ctx, { type: 'past', fact })).toBe(false);
    happened(ctx, fact, 600);
    expect(holds(ctx, { type: 'past', fact })).toBe(true);
    expect(holds(ctx, { type: 'past', fact, minYears: 1, maxYears: 3 })).toBe(true);
    expect(holds(ctx, { type: 'past', fact, minYears: 3 })).toBe(false);
    expect(holds(ctx, { type: 'past', fact, maxYears: 0.5 })).toBe(false);
  });

  it('a vote won is not a vote lost, a promotion is not a relegation', () => {
    const ctx = veteran();
    for (const fact of ['motionWon', 'promoted', 'tieMade', 'groupGoalReached'] as const) happened(ctx, fact);
    for (const fact of ['motionLost', 'relegated', 'tieBroken', 'groupGoalMissed'] as const) expect(holds(ctx, { type: 'past', fact }), fact).toBe(false);
  });

  it('a tie broken and mended since is not a broken one', () => {
    const ctx = veteran();
    happened(ctx, 'tieBroken');
    const [, pair] = storedRivalriesOf(ctx.world, US)[0]!;
    pair.type = 'neutral';
    expect(holds(ctx, { type: 'past', fact: 'tieBroken' })).toBe(true);
    pair.type = 'twinned';
    expect(holds(ctx, { type: 'past', fact: 'tieBroken' })).toBe(false);
  });

  it('is about the last time, among those as old as it asks', () => {
    const ctx = veteran();
    happened(ctx, 'quit', 1500);
    const first = ctx.world.formerMembers!.at(-1)!.name;
    happened(ctx, 'quit', 100);
    const last = ctx.world.formerMembers!.at(-1)!.name;
    expect(pastEpisode(ctx.world, ctx.data, { type: 'past', fact: 'quit' })?.params?.former).toBe(last);
    expect(pastEpisode(ctx.world, ctx.data, { type: 'past', fact: 'quit', minYears: 1 })?.params?.former).toBe(first);
  });

  it('is about his group: with another one it starts again, and who has come back has not left', () => {
    const ctx = veteran();
    for (const fact of ['quit', 'motionWon', 'groupGoalMissed'] as const) happened(ctx, fact);
    const card = ctx.world.formerMembers!.at(-1)!;
    const p = getProtagonist(ctx.world);
    const own = p.groupId!;
    ctx.world.members[card.memberId]!.groupId = own;
    expect(holds(ctx, { type: 'past', fact: 'quit' })).toBe(false);
    ctx.world.members[card.memberId]!.groupId = null;
    p.groupId = Object.keys(ctx.world.groups).find((id) => id !== own)!;
    for (const fact of ['quit', 'motionWon', 'groupGoalMissed'] as const) expect(holds(ctx, { type: 'past', fact }), fact).toBe(false);
  });

  it('gives a name to the texts, the same one to the end of the story', () => {
    const data = dataWithContent([
      { id: 'st-back-door', titleKey: 'test.a', bodyKey: 'test.b', conditions: [{ type: 'past', fact: 'quit', minYears: 1 }], choices: [{ id: 'go', effects: [{ type: 'chain', eventId: 'st-back-in', delayDays: 10 }] }] },
      { id: 'st-back-in', phase: 'chain', titleKey: 'test.a', bodyKey: 'test.b', choices: [{ id: 'end', effects: [] }] },
    ]);
    const ctx = veteran(data);
    expect(prepareEvent(ctx, eventDef(data, 'st-back-door')!)).toBeNull();
    happened(ctx, 'quit', 700);
    const { name, gender } = ctx.world.formerMembers!.at(-1)!;
    const def = eventDef(data, 'st-back-door')!;
    fireEvent(ctx, def, prepareEvent(ctx, def)!);
    const first = ctx.world.events.pending[0]!;
    expect(first.scope.params).toMatchObject({ former: name, former_g: gender });
    // Somebody else leaves in the meantime.
    happened(ctx, 'quit', 500);
    expect(resolveDecision(ctx, first.messageId, 'go')).toEqual({ ok: true });
    ctx.setDate(addDays(ctx.world.date, 10));
    runScheduled(ctx);
    expect(ctx.world.events.pending[0]!.scope.params).toMatchObject({ former: name, former_g: gender });
    expect(name).not.toBe(ctx.world.formerMembers!.at(-1)!.name);
  });
});

describe('condition tenure', () => {
  it('adds up all the spells, and counts once the days with two roles', () => {
    const ctx = veteran();
    const { world, data } = ctx;
    const p = getProtagonist(world);
    const ago = (days: number) => addDays(world.date, -days);
    p.career.roleHistory = [
      { roleId: 'board-member', from: ago(2000), to: ago(1500) },
      { roleId: 'vice-leader', from: ago(1700), to: ago(1200) },
      { roleId: 'card-holder', from: ago(1200), to: ago(400) },
      { roleId: 'group-leader', from: ago(400), to: null },
    ] as never;
    const days = (c: { level?: number; roles?: string[] }) => Math.round(yearsHeld(world, data, c) * DAYS_PER_YEAR);
    expect(days({ level: 4 })).toBe(800 + 400);
    expect(days({ level: 5 })).toBe(400);
    expect(days({ roles: ['vice-leader'] })).toBe(500);
    expect(holds(ctx, { type: 'tenure', level: 4, minYears: 3 })).toBe(true);
    expect(holds(ctx, { type: 'tenure', level: 5, minYears: 3 })).toBe(false);
  });
});

describe('conditions on what is there already', () => {
  it('event: minDays asks for something not too fresh', () => {
    const ctx = veteran();
    const asks = (more: object) => holds(ctx, { type: 'event', id: 'old-one', fired: true, ...more });
    expect(asks({ minDays: 400 })).toBe(false);
    ctx.world.events.history['old-one'] = { count: 1, lastFired: addDays(ctx.world.date, -300) };
    expect(asks({})).toBe(true);
    expect(asks({ minDays: 400 })).toBe(false);
    expect(asks({ minDays: 300 })).toBe(true);
    expect(asks({ minDays: 200, withinDays: 250 })).toBe(false);
  });

  it('groupPeople: everybody in the group, those without a card of their own too', () => {
    const ctx = veteran();
    const group = ctx.world.groups[getProtagonist(ctx.world).groupId!]!;
    const all = group.memberIds.length + group.baseMembers;
    expect(group.baseMembers).toBeGreaterThan(0);
    expect(holds(ctx, { type: 'stat', key: 'groupPeople', min: all, max: all })).toBe(true);
    expect(holds(ctx, { type: 'stat', key: 'groupPeople', min: all + 1 })).toBe(false);
  });
});

describe('words of the past', () => {
  const data = realData();

  it('two conditions, also inside another one, give a word each', () => {
    const conditions = [{ type: 'past', fact: 'quit' }, { type: 'any', conditions: [{ type: 'past', fact: 'tieMade' }] }];
    const ctx = veteran(dataWithContent([{ id: 'both', conditions }]));
    happened(ctx, 'quit');
    happened(ctx, 'tieMade');
    const { params } = prepareEvent(ctx, eventDef(ctx.data, 'both')!)!;
    expect(params.former).toBeTruthy();
    expect(params.pastClub).toBeTruthy();
  });

  it('every decision that uses one asks for a fact that gives it, or follows from one that does', () => {
    const gives = (e: EventDef, word: string): boolean => e.conditions.some((c) => c.type === 'past' && PAST_WORDS[c.fact] === word);
    const parents = (e: EventDef) => data.events.filter((x) => JSON.stringify(x.choices).includes(`"eventId":"${e.id}"`));
    const has = (e: EventDef, word: string): boolean => gives(e, word) || (parents(e).length > 0 && parents(e).every((x) => has(x, word)));
    for (const e of data.events) for (const word of ['former', 'pastClub']) if (eventNeeds(data, e).includes(word) && !(word in e.actors)) expect(has(e, word), `${e.id} ${word}`).toBe(true);
  });
});

describe('decisions that could never come out', () => {
  const data = realData();

  it('the colleague who supports the others: on a working day after a match that went badly', () => {
    const ctx = setup(data);
    const p = getProtagonist(ctx.world);
    const def = eventDef(data, 'colleague-rival-fan')!;
    const [match] = ourMatches(ctx.world);
    const opponentId = match!.home === US ? match!.away : match!.home;
    p.job = { ...p.job!, kind: 'worker' };
    const seen: string[] = [];
    for (let d = 0; d < 14; d++) {
      ctx.setDate(addDays(match!.date, d));
      p.career.lastMatch = { matchId: match!.id, date: match!.date, home: true, opponentId, outcome: 'loss', attended: true };
      if (prepareEvent(ctx, def)) seen.push(ctx.world.date);
    }
    expect(seen.length).toBeGreaterThan(0);
    for (const date of seen) {
      expect(date > match!.date && date <= addDays(match!.date, 2)).toBe(true);
      expect([1, 2, 3, 4, 5]).toContain(weekday(date));
    }
  });

  it('murmurs and the vote on the leader ask for a cohesion that does happen, and none of them splits the group', () => {
    const limit = (id: string) => eventDef(data, id)!.conditions.flatMap((c) => (c.type === 'stat' && c.key === 'groupCohesion' ? [c.max!] : []))[0]!;
    // Lowest month of ten seasons in six careers: from 58 to 73.
    expect(limit('sp-murmurs')).toBeGreaterThanOrEqual(64);
    expect(limit('vo-confidence')).toBeGreaterThanOrEqual(64);
    // Who asks to leave does split it: there the threshold stays where it was.
    expect(limit('sp-ultimatum')).toBe(50);
    for (const id of ['sp-murmurs', 'vo-confidence']) expect(JSON.stringify(eventDef(data, id)!.choices)).not.toContain('"type":"split"');
  });

  it('they are about who leads, so he does not, and nobody asks a vote on himself or during another one', () => {
    const murmurs = eventDef(data, 'sp-murmurs')!;
    const vote = eventDef(data, 'vo-confidence')!;
    const ready = (role: string) => {
      const ctx = veteran(data, role);
      const p = getProtagonist(ctx.world);
      ctx.world.groups[p.groupId!]!.stats.cohesion = 62;
      p.career.hubVisits.lastOn = ctx.world.date;
      return ctx;
    };
    const board = ready('board-member');
    const group = board.world.groups[getProtagonist(board.world).groupId!]!;
    expect(prepareEvent(board, murmurs)).not.toBeNull();
    for (let i = 0; i < 30; i++) expect(prepareEvent(board, vote)!.actors.promoter).not.toBe(group.roles['group-leader']![0]);
    for (const def of [murmurs, vote]) expect(prepareEvent(ready('group-leader'), def), def.id).toBeNull();
    getProtagonist(board.world).career.motion = { groupId: group.id, leaderId: group.roles['group-leader']![0]!, calledOn: board.world.date, voteOn: addDays(board.world.date, 5), push: 0 };
    expect(prepareEvent(board, vote)).toBeNull();
  });
});

describe('better nothing than the same decision again', () => {
  const choices = [{ id: 'yes', effects: [] }];
  const only = (def: object, staleChance = 0): GameData => {
    const data = dataWithContent([{ id: 'known', repeatable: true, cooldownDays: 0, choices, ...def }]);
    Object.assign(data.balance.events.pace, { morningChance: 1 });
    Object.assign(data.balance.events.novelty, { staleDays: 1000, staleChance });
    return data;
  };
  /** Mornings out of 200 in which it comes out, seen `ago` days before. */
  function mornings(data: GameData, ago: number | null): number {
    const ctx = testContext(data);
    let n = 0;
    for (let i = 0; i < 200; i++) {
      ctx.world.events.pending = [];
      ctx.world.events.randomToday.day = '';
      ctx.world.events.history = ago === null ? {} : { known: { count: 1, lastFired: addDays(ctx.world.date, -ago) } };
      runEventPass(ctx, 'morning');
      if ((ctx.world.events.history.known?.count ?? 0) > (ago === null ? 0 : 1)) n += 1;
    }
    return n;
  }

  it('one seen not long ago gives way to a quiet day', () => {
    expect(mornings(only({}), null)).toBe(200);
    expect(mornings(only({}), 999)).toBe(0);
    expect(mornings(only({}), 1000)).toBe(200);
  });

  it('now and then it does come out, as often as the balance says', () => {
    const share = mornings(only({}, 0.35), 500) / 200;
    expect(share).toBeGreaterThan(0.22);
    expect(share).toBeLessThan(0.48);
  });

  it('news without a choice are not decisions', () => {
    expect(mornings(only({ choices: [] }), 10)).toBe(200);
  });

  it('what must happen happens: forced, chained and called by the rules', () => {
    expect(mornings(only({ forced: true }), 10)).toBe(200);
    const ctx = testContext(only({ phase: 'chain' }));
    ctx.world.events.history = { known: { count: 1, lastFired: ctx.world.date } };
    expect(triggerEvent(ctx, 'known')).toBe(true);
    expect(ctx.world.events.history.known!.count).toBe(2);
  });
});

describe('physical condition', () => {
  const rest = (ctx: TestContext, days: number): void => {
    for (let i = 0; i < days; i++) {
      ctx.setDate(addDays(ctx.world.date, 1));
      careerSystem.onDayStart!(ctx);
    }
  };

  it('comes back by itself: about ten points in a month, never past 100', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    p.status.condition = 70;
    rest(ctx, 30);
    expect(p.status.condition).toBeGreaterThan(78);
    expect(p.status.condition).toBeLessThan(82);
    rest(ctx, 90);
    expect(p.status.condition).toBe(100);
  });

  it('waits for the end of an injury', () => {
    const ctx = testContext();
    const p = getProtagonist(ctx.world);
    p.status.condition = 60;
    p.status.injuryUntil = addDays(ctx.world.date, 20);
    rest(ctx, 15);
    expect(p.status.condition).toBe(60);
    rest(ctx, 15);
    expect(p.status.condition).toBeGreaterThan(60);
  });
});

describe('names of the groups', () => {
  /** Some names have their own article ("The Bozyz"): never one of ours in front of them. */
  const ARTICLE = /(?<!\p{L})(il|lo|la|i|gli|le|d(el|ello|ella|ei|egli|elle)|a(l|llo|lla|i|gli|lle)|da(l|llo|lla|i|gli|lle)|n(el|ello|ella|ei|egli|elle)|s(ul|ullo|ulla|ui|ugli|ulle)|(l|dell|all|dall|nell|sull)')\s*\{(group|newGroup|otherGroup|thirdGroup)\}/iu;
  const texts = (node: unknown, path = ''): [string, string][] =>
    typeof node === 'string' ? [[path, node]] : Object.entries(node as object).flatMap(([k, v]) => texts(v, path ? `${path}.${k}` : k));

  it('the search finds the wrong ones and leaves the others alone', () => {
    for (const bad of ['Il {group} in campo', 'i {group}', 'dei {group}', 'dal {otherGroup}', "l'{group}", 'negli {newGroup}', 'agli {group}']) expect(ARTICLE.test(bad), bad).toBe(true);
    for (const good of ['il gruppo {group}', 'di {group}', 'da {group}', 'con {otherGroup}', 'a {group}', '{group} e {otherGroup}']) expect(ARTICLE.test(good), good).toBe(false);
  });

  it('in English the article of the name is enough', async () => {
    const i18n = await initI18n('en');
    i18n.addResourceBundle('en', 'translation', { test: { banner: 'At the {group} party. The {group} banner, a {group} card.' } }, true);
    expect(i18n.t('test.banner', { group: 'The Bozyz' })).toBe('At The Bozyz party. The Bozyz banner, a Bozyz card.');
    expect(i18n.t('test.banner', { group: 'Fetaim' })).toBe('At the Fetaim party. The Fetaim banner, a Fetaim card.');
    // In Italian "a" is not an article.
    const it = await initI18n('it');
    it.addResourceBundle('it', 'translation', { test: { hands: 'La pezza è in mano a {group}, del gruppo {group}.' } }, true);
    expect(it.t('test.hands', { group: 'The Bozyz' })).toBe('La pezza è in mano a The Bozyz, del gruppo The Bozyz.');
    expect(it.t('test.hands', { group: 'Gruppo Caruggi' })).toBe('La pezza è in mano a Gruppo Caruggi, del Gruppo Caruggi.');
    // The texts of this test go away again: the other files share these resources.
    for (const { translation } of Object.values(resources)) delete (translation as Record<string, unknown>).test;
  });

  it('no article in front of the name of a group, in either language', () => {
    expect(texts(itTexts).filter(([, s]) => ARTICLE.test(s)).map(([k]) => k)).toEqual([]);
    // In English it can be there for a noun that follows ("the {group} banner"): the renderer says it once.
    expect(texts(enTexts).filter(([, s]) => /\b(the|an?) \{(group|newGroup|otherGroup|thirdGroup)\}(?! [a-z])/i.test(s)).map(([k]) => k)).toEqual([]);
  });
});

/** The four packs of block E: the years weigh, what you have done, a big group, the curva and outside. */
describe('decisions for a career that goes on', () => {
  const PACKS = /^(yr|pa|bg|ou)-|^st-(ages|chair|return|seats|money|halves|officer|pitch)-/;
  const heads = realData().events.filter((e) => PACKS.test(e.id) && e.phase !== 'chain');
  const opens = heads.map((e) => e.conditions.flatMap((c) => (c.type === 'daysPlayed' ? [c.min ?? 0] : []))[0] ?? 0);

  it('none before the fifth season, and they do not open all together', () => {
    expect(Math.min(...opens)).toBeGreaterThanOrEqual(Math.floor(4 * DAYS_PER_YEAR));
    for (let season = 5; season <= 10; season++) {
      const n = opens.filter((d) => Math.floor(d / DAYS_PER_YEAR + 0.01) + 1 === season).length;
      expect(n, `season ${season}`).toBeGreaterThan(0);
      expect(n, `season ${season}`).toBeLessThanOrEqual(heads.length / 3);
    }
  });

  it('they are for who leads or sits on the board, most of them for both', () => {
    const levels = heads.map((e) => e.conditions.find((c) => c.type === 'level')!);
    for (const c of levels) expect(c.type === 'level' && c.min! >= 4).toBe(true);
    expect(levels.filter((c) => c.type === 'level' && c.min === 4 && c.max === undefined).length).toBeGreaterThanOrEqual(heads.length / 2);
  });
});
