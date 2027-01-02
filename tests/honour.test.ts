/**
 * Honour of the groups (M11, block 1): what moves it and by how much, the ceiling of the month, the way back to neutral,
 * how little it weighs elsewhere, and the friends who call for help (sim/rivals/allyCall.ts).
 */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import type { ClashGroupChoice, ClashResolution } from '@/data/schemas/clashesBalance';
import { eventDefSchema, type EventDef } from '@/data/schemas/events';
import { HONOUR_KINDS, HONOUR_WORDS, type HonourKind } from '@/data/schemas/honourBalance';
import enJson from '@/i18n/en.json';
import itJson from '@/i18n/it.json';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { removeRole } from '@/sim/career/roles';
import { applyClash } from '@/sim/clashes/consequences';
import { buildClashContext, leaderChoice } from '@/sim/clashes/open';
import { sidePowers } from '@/sim/clashes/power';
import { getClashStory } from '@/sim/clashes/story';
import { getCurvaRelation, updateCurvaRelations } from '@/sim/curva/relations';
import { evaluateCondition } from '@/sim/events/conditions';
import { applyEffect } from '@/sim/events/effects';
import { expireDecisions, prepareEvent, resolveDecision } from '@/sim/events/engine';
import { cohesionTerms } from '@/sim/group/cohesion';
import { monthOfFactions, reactToClash } from '@/sim/group/demands';
import { changeHonour, driftHonour, honourOf, honourPull, honourWord, leadingGroup, type HonourState } from '@/sim/group/honour';
import { protagonistGroupId } from '@/sim/group/queries';
import { runRecruitment } from '@/sim/group/recruitment';
import type { Faction, Group } from '@/sim/group/types';
import { getGroupDetail } from '@/sim/group/views';
import { getProtagonist } from '@/sim/members/people';
import { pairKey } from '@/sim/members/relations';
import { setRivalry } from '@/sim/rivals/relations';
import { rivalsSystem } from '@/sim/rivals/system';
import { answerTerms } from '@/sim/rivals/ties';
import { getFanbases } from '@/sim/rivals/views';
import { as, US } from './clubHelpers';
import { castOf, dataWith, realData, testContext, type TestContext } from './helpers';
import { buildGroup } from './m3helpers';

const real = realData();
const cfg = real.balance.honour;
const FRIEND = 'atalanda';
const FOE = 'spetia';
const noScope = { actors: {}, params: {} };

const stateOf = (value: number): HonourState => ({ value, reasons: [], month: '2000-01', moved: 0 });
const ownGroup = (ctx: { world: World }): Group => ctx.world.groups[protagonistGroupId(ctx.world)!]!;
const kinds = (group: { honour?: HonourState } | null): HonourKind[] => (group?.honour?.reasons ?? []).map((r) => r.kind);

describe('value', () => {
  it('nobody has one until something happens, and then it is neutral', () => {
    const ctx = testContext(real, 3);
    const group = ownGroup(ctx);
    expect(group.honour).toBeUndefined();
    expect([honourOf(real, group), honourPull(real, group), honourOf(real, null)]).toEqual([50, 0, 50]);
    driftHonour(ctx.world, real);
    expect(group.honour).toBeUndefined();
  });

  it('a deed moves it by its number, and is remembered with its day and the other club', () => {
    const ctx = testContext(real, 3);
    for (const kind of HONOUR_KINDS) {
      const group: { honour?: HonourState } = {};
      expect(changeHonour(ctx.world, real, group, kind, { clubId: FOE })).toBe(cfg.deeds[kind]);
      expect(group.honour).toMatchObject({ value: 50 + cfg.deeds[kind], reasons: [{ kind, delta: cfg.deeds[kind], date: ctx.world.date, clubId: FOE }] });
    }
    const half: { honour?: HonourState } = {};
    expect(changeHonour(ctx.world, real, half, 'wordKept', { scale: 0.5 })).toBe(1);
  });

  it('never more than ten points net in a month, either way; the next month starts again', () => {
    const ctx = testContext(real, 3);
    for (const [kind, sign] of [['allyBetrayed', -1], ['braveFight', 1]] as const) {
      ctx.setDate('2026-10-01');
      const group: { honour?: HonourState } = {};
      for (let i = 0; i < 5; i++) changeHonour(ctx.world, real, group, kind);
      expect(group.honour!.value).toBe(50 + sign * 10);
      // The deed is remembered even when it moves nothing.
      expect(group.honour!.reasons.at(-1)).toMatchObject({ kind, delta: 0 });
      // Net: the other way there is room again.
      expect(changeHonour(ctx.world, real, group, sign < 0 ? 'fairFight' : 'outnumbered')).toBe(sign < 0 ? 3 : -4);
      ctx.setDate('2026-11-01');
      for (let i = 0; i < 5; i++) changeHonour(ctx.world, real, group, kind);
      expect(group.honour!.value).toBe(50 + sign * (20 - (sign < 0 ? 3 : 4)));
    }
  });

  it('stays between 0 and 100 and keeps only the last reasons', () => {
    const ctx = testContext(real, 3);
    const low = { honour: stateOf(3) };
    expect(changeHonour(ctx.world, real, low, 'allyBetrayed')).toBe(-3);
    expect(low.honour.value).toBe(0);
    for (let i = 0; i < 20; i++) changeHonour(ctx.world, real, low, 'wordKept');
    expect(low.honour.reasons).toHaveLength(cfg.reasonsMax);
  });

  it('goes back to 50 by 4% of the distance a month, for everybody, and never past it', () => {
    const ctx = testContext(real, 3);
    const ours = ownGroup(ctx);
    const theirs = ctx.world.fanbases[FOE]!.aggregateGroups[0]!;
    ours.honour = stateOf(100);
    theirs.honour = stateOf(0);
    driftHonour(ctx.world, real);
    expect([ours.honour.value, theirs.honour.value]).toEqual([98, 2]);
    for (let i = 0; i < 400; i++) driftHonour(ctx.world, real);
    expect([ours.honour.value, theirs.honour.value]).toEqual([50, 50]);
  });

  it('is said in words, the same distance on both sides', () => {
    expect([0, 20, 21, 40, 41, 50, 59, 60, 79, 80, 100].map((v) => honourWord(real, v))).toEqual([
      'none', 'none', 'poor', 'poor', 'plain', 'plain', 'plain', 'good', 'good', 'high', 'high',
    ]);
  });
});

/** A fight with its end already decided. `help`: people of a friendly fanbase who are with us. */
interface Fight {
  own?: number;
  their?: number;
  help?: number;
  end: ClashResolution;
  choice?: ClashGroupChoice;
  ambushed?: boolean;
}

/** One end only, without loot or losses of its own. */
const quiet = (mutate: (d: GameData) => void = () => undefined): GameData =>
  dataWith((d) => {
    for (const fx of Object.values(d.balance.clashes.outcomes)) Object.assign(fx, { loot: 0, pezzaLoss: 0, pezzaCapture: 0, materialLoss: 0 });
    mutate(d);
  });

function fought(ctx: TestContext, { own = 30, their = 30, help = 0, end, choice = 'confront', ambushed = false }: Fight) {
  const { world, data } = ctx;
  const group = ownGroup(ctx);
  const context = buildClashContext(
    ctx,
    { place: 'station', opponentClubId: FOE, ownNumbers: own, opponentNumbers: their, ambushed, canAmbush: choice === 'ambush', protagonistPresent: false },
    group.id,
  );
  context.allies = help > 0 ? [{ clubId: FRIEND, numbers: help }] : [];
  world.fanbases[US]!.groupRelations = {};
  const powers = sidePowers(world, data, context, help > 0 ? 'reinforcements' : choice);
  const groupChoice = help > 0 ? 'reinforcements' : choice;
  const { record } = applyClash(ctx, { id: 'clash-t', context, groupChoice, resolution: end, powers, odds: 0.5, stance: null, phases: [] }, ctx.rng);
  return { record, group, theirs: leadingGroup(world, FOE) };
}

describe('clashes', () => {
  const cases: [string, Fight, HonourKind | null, HonourKind | null][] = [
    ['won two to one', { own: 60, end: 'win' }, 'outnumbered', 'braveFight'],
    ['won two to one thanks to who came to help', { own: 30, help: 30, end: 'win' }, 'outnumbered', 'braveFight'],
    ['lost two to one', { own: 60, end: 'defeat' }, null, 'braveFight'],
    ['won with a few more', { own: 52, end: 'win' }, null, 'braveFight'],
    ['even, won', { end: 'win' }, 'fairFight', 'fairFight'],
    ['even, they ran', { end: 'decisiveWin' }, 'fairFight', null],
    ['even, lost', { end: 'defeat' }, 'fairFight', 'fairFight'],
    ['even, we ran', { end: 'flight' }, null, 'fairFight'],
    ['outnumbered, a draw', { own: 30, their: 50, end: 'draw' }, 'braveFight', null],
    ['outnumbered two to one, lost', { own: 30, their: 60, end: 'defeat' }, 'braveFight', 'outnumbered'],
    ['our ambush', { end: 'win', choice: 'ambush' }, 'ambush', 'fairFight'],
    ['our ambush, two to one: one reason only', { own: 60, end: 'win', choice: 'ambush' }, 'ambush', 'braveFight'],
    ['our ambush, outnumbered', { own: 30, their: 60, end: 'win', choice: 'ambush' }, 'ambushUnderdog', null],
    ['their ambush', { end: 'draw', ambushed: true }, 'fairFight', 'ambush'],
    ['the police', { own: 90, end: 'police', choice: 'ambush' }, null, null],
    ['nobody fought', { end: 'withdrawn' }, null, null],
  ];
  it.each(cases)('%s', (_, fight, ours, theirs) => {
    const ctx = testContext(quiet(), 5, { followedClubId: US });
    const r = fought(ctx, fight);
    expect(kinds(r.group)).toEqual(ours ? [ours] : []);
    expect(kinds(r.theirs)).toEqual(theirs ? [theirs] : []);
    expect(r.record.honour).toEqual(ours ? { kind: ours, delta: cfg.deeds[ours] } : undefined);
    if (ours) expect(r.group.honour!.reasons[0]!.clubId).toBe(FOE);
    if (theirs) expect(r.theirs!.honour!.reasons[0]!.clubId).toBe(US);
    ctx.world.clashes.history.push(r.record);
    expect(getClashStory(ctx.world, r.record.id)!.honour).toEqual(r.record.honour ?? null);
  });

  it('respect and reputation of a clash are the same as ever; a pezza taken unfairly is worth half', () => {
    const data = quiet((d) => {
      d.balance.clashes.outcomes.win.pezzaCapture = 1;
    });
    const gain = (fight: Omit<Fight, 'end'>) => {
      const ctx = testContext(data, 5, { followedClubId: US });
      const { stats } = ownGroup(ctx);
      Object.assign(stats, { respect: 30, reputation: 30 });
      expect(fought(ctx, { ...fight, end: 'win' }).record.pezzaTaken).toBe(true);
      return [stats.respect - 30, stats.reputation - 30].map((x) => Math.round(x * 10) / 10);
    };
    const { respect, reputation } = data.balance.clashes.outcomes.win;
    const { captureRespect, captureReputation } = data.balance.clashes.pezza;
    const full = [respect + captureRespect, reputation + captureReputation];
    const half = [respect + captureRespect / 2, reputation + captureReputation / 2];
    expect(gain({})).toEqual(full);
    expect(gain({ own: 52 })).toEqual(full);
    expect(gain({ own: 30, their: 60, choice: 'ambush' })).toEqual(full);
    expect(gain({ own: 60 })).toEqual(half);
    expect(gain({ choice: 'ambush' })).toEqual(half);
  });
});

describe('small weights', () => {
  /** What `read` gives with no state, at 50, at 0 and at 100. */
  function at<T>(read: (ctx: TestContext, group: Group) => T, make = () => testContext(real, 6, { followedClubId: US })): T[] {
    return [null, 50, 0, 100].map((value) => {
      const ctx = make();
      const group = ownGroup(ctx);
      if (value !== null) group.honour = stateOf(value);
      return read(ctx, group);
    });
  }

  it('cohesion: nothing at 50, three points at most', () => {
    const [none, neutral, low, high] = at((ctx, group) => cohesionTerms(ctx.world, real, group));
    expect(none).toEqual(neutral);
    expect(none).not.toHaveProperty('honour');
    expect([low!.honour, high!.honour]).toEqual([-3, 3]);
    expect(none!.target - low!.target).toBeCloseTo(3, 1);
    expect(high!.target - none!.target).toBeCloseTo(3, 1);
  });

  it('twinnings: one more term, zero at 50', () => {
    const terms = at((ctx, group) => answerTerms(ctx.world, real, { action: 'twin', clubId: FRIEND, groupId: group.id, proposerId: ctx.world.protagonistId }));
    expect(terms.map((t) => t.honour)).toEqual([0, 0, -cfg.weights.tie / 2, cfg.weights.tie / 2]);
    for (const t of terms) expect({ ...t, honour: 0 }).toEqual(terms[0]);
  });

  it('the other groups of the curva: a little, both ways', () => {
    const [none, neutral, low, high] = at((ctx, group) => {
      const other = buildGroup(ctx, 3, { respect: 20 }).group;
      for (let i = 0; i < 60; i++) updateCurvaRelations(ctx.world, real, US);
      return getCurvaRelation(ctx.world, US, group.id, other.id)!.value;
    });
    expect(neutral).toBe(none);
    expect(low).toBeLessThan(none!);
    expect(high).toBeGreaterThan(none!);
    expect(high! - none!).toBeLessThanOrEqual(cfg.weights.curvaRelation / 2 + 0.5);
  });

  it('who joins: one point of loyalty and reliability at most, as many people, the same draws', () => {
    const data = dataWith((d) => {
      Object.assign(d.balance.group.recruitment, { base: 10, respectFactor: 0, reputationFactor: 0, imageFactor: 0, noise: 0, ideologyReject: 0 });
      const caps = d.balance.group.size.maxDetailedMembers;
      for (const k of Object.keys(caps) as (keyof typeof caps)[]) caps[k] = 999;
    });
    const runs = at((ctx, group) => {
      const before = new Set(group.memberIds);
      const { joined } = runRecruitment(ctx, group);
      const people = group.memberIds.filter((id) => !before.has(id)).map((id) => ctx.world.members[id]!);
      return { joined, people, next: ctx.rng.float() };
    }, () => testContext(data, 6, { followedClubId: US }));
    const [none, neutral, low, high] = runs;
    expect(none!.people.length).toBeGreaterThan(0);
    for (const r of runs) expect([r.joined, r.people.length, r.next]).toEqual([none!.joined, none!.people.length, none!.next]);
    none!.people.forEach((m, i) => {
      const values = (r: typeof none) => [r!.people[i]!.attributes.loyalty, r!.people[i]!.hidden.reliability];
      const clamped = (d: number) => values(none).map((v) => Math.min(20, Math.max(1, v + d)));
      expect(values(neutral)).toEqual(values(none));
      expect(values(low)).toEqual(clamped(-1));
      expect(values(high)).toEqual(clamped(1));
      expect(m.attributes.courage).toBe(high!.people[i]!.attributes.courage);
    });
  });

  it('factions: the old guard takes it harder, and nothing moves at 50', () => {
    const faction = (kind: Faction['kind'], group: Group, memberId: string): Faction => ({
      id: `f-${kind}`, groupId: group.id, kind, leaderId: memberId, memberIds: [memberId], strength: 0.01,
      meanAge: 40, ideologyPosition: 0, ideologyIntensity: 0, internalRelation: 0, formedOn: '2026-07-01',
    });
    const moods = (act: (ctx: TestContext, group: Group) => void, value: number | null) => {
      const ctx = testContext(quiet(), 6, { followedClubId: US });
      const { group } = as(ctx, 'card-holder');
      if (value !== null) group.honour = stateOf(value);
      const people = group.memberIds.filter((id) => id !== ctx.world.protagonistId);
      const list = [faction('oldGuard', group, people[0]!), faction('circle', group, people[1]!)];
      group.factionIds = list.map((f) => f.id);
      for (const f of list) ctx.world.factions[f.id] = f;
      act(ctx, group);
      return list.map((f) => f.mood ?? 0);
    };
    const month = (ctx: TestContext, group: Group) => monthOfFactions(ctx, group);
    expect(moods(month, null)).toEqual([0, 0]);
    expect(moods(month, 50)).toEqual([0, 0]);
    expect(moods(month, 0)).toEqual([-0.5, -0.2]);
    expect(moods(month, 100)).toEqual([0.5, 0.2]);
    const [old, others] = moods((ctx) => {
      const { record } = fought(ctx, { end: 'win', choice: 'ambush' });
      record.arrested = 0;
      ctx.world.clashes.history.push(record);
      reactToClash(ctx, record.id);
    }, null);
    expect([old, others]).toEqual([-0.5, -0.2]);
  });
});

describe('events', () => {
  it('conditions: the value and the last deeds of his group', () => {
    const ctx = testContext(real, 6, { followedClubId: US });
    const group = ownGroup(ctx);
    const holds = (c: Parameters<typeof evaluateCondition>[1]) => evaluateCondition(ctx, c, noScope);
    expect([holds({ type: 'honour', min: 50, max: 50 }), holds({ type: 'honour', max: 35 })]).toEqual([true, false]);
    expect(holds({ type: 'honourReason', kinds: [...HONOUR_KINDS], withinDays: 999 })).toBe(false);
    changeHonour(ctx.world, real, group, 'ambush', { clubId: FOE });
    ctx.setDate(addDays(ctx.world.date, 10));
    expect(holds({ type: 'honourReason', kinds: ['ambush'], withinDays: 10 })).toBe(true);
    expect(holds({ type: 'honourReason', kinds: ['ambush'], withinDays: 9 })).toBe(false);
    expect(holds({ type: 'honourReason', kinds: ['outnumbered'], withinDays: 10 })).toBe(false);
    const p = getProtagonist(ctx.world);
    p.groupId = null;
    p.career.affiliatedGroupId = null;
    expect([holds({ type: 'honour', min: 0 }), holds({ type: 'honourReason', kinds: ['ambush'], withinDays: 99 })]).toEqual([false, false]);
  });

  it('{honourClub} is the club of the deed, and an event that names it waits for one', () => {
    const data = dataWith((d) => {
      const def = { id: 't-deed', conditions: [{ type: 'honourReason', kinds: ['fairFight', 'wordKept'], withinDays: 30 }] };
      d.events = [eventDefSchema.parse(def) as EventDef];
      d.text.params['event.t-deed.body'] = ['honourClub'];
    });
    const ctx = testContext(data, 6, { followedClubId: US });
    const group = ownGroup(ctx);
    const prepared = () => prepareEvent(ctx, data.events[0]!);
    expect(prepared()).toBeNull();
    changeHonour(ctx.world, data, group, 'wordKept');
    expect(prepared()).toBeNull();
    changeHonour(ctx.world, data, group, 'fairFight', { clubId: FOE });
    expect(prepared()?.params.honourClub).toBe(data.world.clubs.clubs.find((c) => c.id === FOE)!.name);
  });

  it('the story of a mourning counts: respected, or denied in front of everybody', () => {
    const effects = (id: string, choice: string) => real.events.find((e) => e.id === id)!.choices.find((c) => c.id === choice)!.effects;
    const deeds = (id: string, choice: string) => effects(id, choice).flatMap((e) => (e.type === 'honour' ? [e.kind] : []));
    expect(deeds('st-mourning-news', 'flowers')).toEqual(['mourningRespected']);
    expect(deeds('st-mourning-news', 'words')).toEqual(['mourningRespected']);
    expect(deeds('st-mourning-news', 'nothing')).toEqual([]);
    expect(deeds('st-mourning-out', 'deny')).toEqual(['mourningIgnored']);
    const ctx = testContext(real, 6, { followedClubId: US });
    applyEffect(ctx, { type: 'honour', kind: 'mourningRespected' }, { ...noScope, clubs: { opponent: FOE } });
    expect(ownGroup(ctx).honour).toMatchObject({ value: 54, reasons: [{ kind: 'mourningRespected', clubId: FOE }] });
  });
});

/* ----------------------------------------------------------- calls for help */

const ask = (id: string, answers: string[]): EventDef =>
  eventDefSchema.parse({
    id,
    ...castOf(id),
    phase: 'chain',
    repeatable: true,
    cooldownDays: 0,
    important: true,
    expiresInDays: id === 'hn-call-day' ? 1 : 3,
    choices: answers.map((answer) => ({ id: answer, effects: answer === 'neutral' ? [] : [{ type: 'allyCall', answer }] })),
    defaultChoice: answers.at(-1),
  }) as EventDef;
const CALL_EVENTS = [
  ask('hn-call-leader', ['go', 'refuse', 'silent']),
  ask('hn-call-advice', ['advise', 'adviseNo', 'neutral']),
  ask('hn-call-day', ['leave', 'stay']),
  ask('hn-call-member', ['join', 'skip']),
];

/** One call a season, no loot, no police; `npc`: what the leaders who are not the protagonist say. */
const callData = (npc: 'yes' | 'no' | null = null, mutate: (d: GameData) => void = () => undefined): GameData =>
  quiet((d) => {
    d.events = structuredClone(CALL_EVENTS);
    d.tasks = [];
    d.balance.honour.allyCall.secondChance = 0;
    if (npc) d.balance.honour.allyCall.npc.base = npc === 'yes' ? 50 : -50;
    for (const p of Object.values(d.balance.clashes.places)) p.police = 0;
    Object.assign(d.balance.clashes.police, { escort: 0, heatWeight: 0 });
    mutate(d);
  });

const call = (ctx: { world: World }) => ctx.world.diplomacy?.call ?? null;
const pendingOf = (ctx: { world: World }, id: string) => ctx.world.events.pending.find((d) => d.eventId === id);
const MSG = ['rivalsMsg', 'call', ''].join('.');
const told = (ctx: { world: World }) => ctx.world.inbox.filter((m) => m.titleKey.startsWith(MSG)).map((m) => m.titleKey.slice(MSG.length).replace('.title', ''));
const withFriend = (ctx: { world: World }) => (ctx.world.rivalries[pairKey(US, FRIEND)]?.history ?? []).map((h) => h.kind);
const withFoe = (ctx: { world: World }) => (ctx.world.rivalries[pairKey(US, FOE)]?.history ?? []).map((h) => h.kind);

/** One friend, who has one enemy near enough; the protagonist has this role. */
function friends(data: GameData, role: string, seed = 7): { ctx: TestContext; group: Group } {
  const ctx = testContext(data, seed, { followedClubId: US });
  const { group } = as(ctx, role);
  group.treasury = 5000;
  ctx.world.rivalries = {};
  for (const id of Object.keys(ctx.world.clubs)) {
    if (id !== US) setRivalry(ctx.world, data, US, id, id === FRIEND ? 85 : 0);
    if (id !== FRIEND) setRivalry(ctx.world, data, FRIEND, id, id === US ? 85 : id === FOE ? -85 : 0);
  }
  rivalsSystem.init?.(ctx);
  return { ctx, group };
}

/** A day: the rivals first, then what nobody has answered, as in the order of the systems. */
function day(ctx: TestContext): void {
  ctx.setDate(addDays(ctx.world.date, 1));
  rivalsSystem.onDayStart!(ctx);
  expireDecisions(ctx);
}
function until(ctx: TestContext, done: () => boolean, max = 330): void {
  for (let i = 0; i < max && !done(); i++) day(ctx);
  expect(done()).toBe(true);
}
const opened = (ctx: TestContext) => until(ctx, () => call(ctx) !== null);
const answer = (ctx: TestContext, id: string, choice: string) =>
  expect(resolveDecision(ctx, pendingOf(ctx, id)!.messageId, choice)).toEqual({ ok: true });

describe('a friend calls for help', () => {
  it('asks the leader: who, against whom, when and at what price; never on a day of ours', () => {
    const { ctx, group } = friends(callData(), ROLE.groupLeader);
    opened(ctx);
    const c = call(ctx)!;
    expect(c).toMatchObject({ friend: FRIEND, opponent: FOE, groupId: group.id, stage: 'asked', asked: 'leader' });
    const { days, numbers } = cfg.allyCall;
    expect(c.day >= addDays(ctx.world.date, days.min) && c.day <= addDays(ctx.world.date, days.max)).toBe(true);
    expect(ctx.world.agenda.some((e) => e.kind === 'match' && e.date === c.day)).toBe(false);
    expect(c.numbers).toBeLessThanOrEqual(numbers.own.max);
    expect(Number.isInteger(c.cost) && c.cost > 0).toBe(true);
    const { scope } = pendingOf(ctx, 'hn-call-leader')!;
    expect(scope.params).toMatchObject({ callDay: c.day, callCost: c.cost });
    expect(scope.clubs).toEqual({ friend: FRIEND, opponent: FOE });
  });

  it('nobody calls without a friend, or when the friend has no enemy; no draw of the engine is used', () => {
    for (const spoil of [(w: World) => setRivalry(w, real, US, FRIEND, 0), (w: World) => setRivalry(w, real, FRIEND, FOE, 0)]) {
      const { ctx } = friends(callData(), ROLE.groupLeader);
      spoil(ctx.world);
      const before = JSON.stringify(ctx.rng.getState());
      for (let i = 0; i < 330; i++) day(ctx);
      expect(call(ctx)).toBeNull();
      expect(JSON.stringify(ctx.rng.getState())).toBe(before);
    }
  });

  it('once or twice a season', () => {
    for (const [secondChance, calls] of [[0, 1], [1, 2]] as const) {
      const counts = [1, 2, 3, 4, 5, 6].map((seed) => {
        const { ctx, group } = friends(callData('no', (d) => void (d.balance.honour.allyCall.secondChance = secondChance)), 'card-holder', seed);
        ctx.world.season = 2026;
        for (let i = 0; i < 330; i++) day(ctx);
        return kinds(group).filter((k) => k === 'allyRefused').length;
      });
      // A day without a transport or free of matches can fail, two calls can fall on the same day: never more than drawn.
      expect(Math.max(...counts)).toBe(calls);
      for (const n of counts) expect(n).toBeGreaterThanOrEqual(1);
    }
  });

  it('a no, a silence and a question left open cost what they say', () => {
    for (const [choice, kind] of [['refuse', 'allyRefused'], ['silent', 'allyIgnored'], [null, 'allyIgnored']] as const) {
      const { ctx, group } = friends(callData(), ROLE.groupLeader);
      opened(ctx);
      if (choice) answer(ctx, 'hn-call-leader', choice);
      else until(ctx, () => call(ctx) === null, 9);
      expect(call(ctx)).toBeNull();
      expect(kinds(group)).toEqual([kind]);
      expect(group.honour!.value).toBe(50 + cfg.deeds[kind]);
      expect(withFriend(ctx)).toEqual(['snub']);
      expect(group.treasury).toBe(5000);
      // The event tells it: no second message.
      expect(told(ctx)).toEqual([]);
      expect(ctx.world.events.pending).toEqual([]);
    }
  });

  it('a yes: on the morning they leave, pay the trip and fight a real clash next to them', () => {
    const { ctx, group } = friends(callData(), ROLE.groupLeader);
    opened(ctx);
    const { day: when, cost, numbers } = call(ctx)!;
    answer(ctx, 'hn-call-leader', 'go');
    expect([group.honour, group.treasury]).toEqual([undefined, 5000]);
    until(ctx, () => pendingOf(ctx, 'hn-call-day') !== undefined, 9);
    expect(ctx.world.date).toBe(when);
    answer(ctx, 'hn-call-day', 'leave');
    expect(group.treasury).toBe(5000 - cost);
    const clash = ctx.world.clashes.pending[0]!;
    expect(clash.context).toMatchObject({ joint: true, opponentClubId: FOE, ownNumbers: numbers, allies: [{ clubId: FRIEND }], protagonistPresent: true });
    // The friends are in it whatever he chooses, and nobody else comes.
    const powers = sidePowers(ctx.world, ctx.data, clash.context, 'confront');
    expect(powers.ownProfile.numbers).toBe(numbers + clash.context.allies![0]!.numbers);
    expect(resolveDecision(ctx, clash.messageId, 'avoid').ok).toBe(false);
    expect(resolveDecision(ctx, clash.messageId, 'confront')).toEqual({ ok: true });
    expect(ctx.world.clashes.history).toHaveLength(1);
    expect(call(ctx)).toBeNull();
    expect(kinds(group)).toContain('allyHelped');
    expect(told(ctx)).toEqual(['helped']);
    expect(withFriend(ctx)).toEqual(['solidarity']);
    expect(withFoe(ctx)).toContain('sided');
  });

  it('a word not kept: staying at home, letting the day go by, or turning back in front of them', () => {
    const ways: ((ctx: TestContext) => void)[] = [
      (ctx) => answer(ctx, 'hn-call-day', 'stay'),
      (ctx) => until(ctx, () => call(ctx) === null, 5),
      (ctx) => {
        answer(ctx, 'hn-call-day', 'leave');
        resolveDecision(ctx, ctx.world.clashes.pending[0]!.messageId, 'withdraw');
      },
    ];
    for (const way of ways) {
      const { ctx, group } = friends(callData(), ROLE.groupLeader);
      opened(ctx);
      answer(ctx, 'hn-call-leader', 'go');
      until(ctx, () => pendingOf(ctx, 'hn-call-day') !== undefined, 9);
      way(ctx);
      expect(call(ctx)).toBeNull();
      expect(kinds(group)).toEqual(['allyBetrayed']);
      expect(withFriend(ctx)).toEqual(['snub']);
    }
  });

  it('the vice leader answers too; the head of external relations only says what he thinks', () => {
    const vice = friends(callData(), ROLE.viceLeader);
    opened(vice.ctx);
    expect(call(vice.ctx)!.asked).toBe('leader');
    for (const [choice, advice] of [['advise', 1], ['adviseNo', -1], ['neutral', 0]] as const) {
      const { ctx, group } = friends(
        callData(null, (d) => Object.assign(d.balance.honour.allyCall.npc, { base: 0.5, relation: 0, aggression: 0, cash: 0, noise: 0, yes: 0.6 })),
        ROLE.externalRelationsHead,
      );
      opened(ctx);
      expect(call(ctx)!.asked).toBe('advice');
      answer(ctx, 'hn-call-advice', choice);
      expect(call(ctx)).toMatchObject({ stage: 'asked', advice });
      day(ctx);
      if (advice > 0) expect(call(ctx)!.stage).toBe('promised');
      else expect(kinds(group)).toEqual(['allyRefused']);
    }
  });

  it('a vice leader who loses the role is not asked any more: the leader decides, and the word is kept', () => {
    const { ctx, group } = friends(callData('yes'), ROLE.viceLeader);
    opened(ctx);
    removeRole(ctx.world, real, ctx.world.protagonistId, ROLE.viceLeader);
    day(ctx);
    expect(pendingOf(ctx, 'hn-call-leader')).toBeUndefined();
    expect(call(ctx)!.stage).toBe('promised');
    until(ctx, () => call(ctx)?.stage !== 'promised', 20);
    expect(pendingOf(ctx, 'hn-call-day')).toBeUndefined();
    expect(kinds(group)).not.toContain('allyBetrayed');
  });

  it('nobody calls against a fanbase we are asking for a truce', () => {
    const { ctx, group } = friends(callData(), ROLE.groupLeader);
    ctx.world.truces = { active: null, ask: { by: 'us', clubId: FOE, groupId: group.id, askedOn: ctx.world.date, dueOn: '2099-01-01', until: '2099-02-01' }, last: null, askedIn: null };
    for (let i = 0; i < 330; i++) day(ctx);
    expect(call(ctx)).toBeNull();
    expect(kinds(group)).toEqual([]);
  });

  it('below the board he goes only if he says so, and the others go anyway', () => {
    for (const joins of [true, false]) {
      const { ctx, group } = friends(callData('yes'), 'active-member');
      opened(ctx);
      const { cost } = call(ctx)!;
      // The event tells him of the yes.
      expect(told(ctx)).toEqual([]);
      answer(ctx, 'hn-call-member', joins ? 'join' : 'skip');
      until(ctx, () => call(ctx)?.stage !== 'promised', 9);
      // The trip alone: a fight fought without him is already over, and may have cost lawyers too.
      expect(group.ledger.reduce((sum, m) => sum + (m.lines.trips ?? 0), 0)).toBe(-cost);
      if (joins) {
        const { stage, context, messageId } = ctx.world.clashes.pending[0]!;
        expect([stage, context.protagonistPresent]).toEqual(['stance', true]);
        resolveDecision(ctx, messageId, 'rear');
      }
      expect(ctx.world.clashes.history).toHaveLength(1);
      expect(ctx.world.clashes.history[0]!.protagonist !== null).toBe(joins);
      expect(kinds(group)).toContain('allyHelped');
    }
  });

  it('without its events the call goes on all the same: the leader decides, a yes is kept', () => {
    const silent = (npc: 'yes' | 'no') => callData(npc, (d) => void (d.events = []));
    const no = friends(silent('no'), ROLE.groupLeader);
    until(no.ctx, () => no.group.honour !== undefined);
    expect([kinds(no.group), told(no.ctx)]).toEqual([['allyRefused'], ['no']]);
    const yes = friends(silent('yes'), 'card-holder');
    until(yes.ctx, () => kinds(yes.group).includes('allyHelped'));
    expect(told(yes.ctx)).toEqual(['yes', 'helped']);
  });

  it('a leader who gave his word does not turn back, however many they are', () => {
    const { ctx, group } = friends(callData(), 'card-holder');
    const context = (theirs: number) =>
      buildClashContext(ctx, { place: 'city', opponentClubId: FOE, ownNumbers: 20, opponentNumbers: theirs, jointWith: { clubId: FRIEND, numbers: 20 }, protagonistPresent: false }, group.id);
    expect(leaderChoice(ctx, context(30))).toBe('confront');
    expect(leaderChoice(ctx, context(2000))).toBe('confront');
    expect(leaderChoice(ctx, { ...context(2000), joint: false, allies: [] })).not.toBe('confront');
  });

  it('same seed, same call, same end', () => {
    const run = (seed: number) => {
      const { ctx, group } = friends(callData('yes'), 'card-holder', seed);
      until(ctx, () => (call(ctx)?.stage ?? 'none') === 'promised');
      answer(ctx, 'hn-call-member', 'skip');
      until(ctx, () => call(ctx) === null, 12);
      return JSON.stringify([ctx.world.date, group.honour, ctx.world.clashes, ctx.world.rivalries, group.treasury]);
    };
    expect(run(3)).toBe(run(3));
    expect(run(3)).not.toBe(run(4));
  });
});

describe('views, texts and saves', () => {
  it('the page of the group and the fanbases show it', () => {
    const ctx = testContext(real, 6, { followedClubId: US });
    const group = ownGroup(ctx);
    setRivalry(ctx.world, real, US, FOE, -60);
    const honourOfFoe = () => getFanbases(ctx.world, real).pairs.find((p) => p.key === pairKey(US, FOE))!.b.honour;
    expect(getGroupDetail(ctx.world, real, group.id).honour).toEqual({ value: 50, reasons: [] });
    expect(honourOfFoe()).toBe('plain');
    changeHonour(ctx.world, real, group, 'ambush', { clubId: FOE });
    changeHonour(ctx.world, real, group, 'wordKept');
    leadingGroup(ctx.world, FOE)!.honour = stateOf(10);
    const { value, reasons } = getGroupDetail(ctx.world, real, group.id).honour;
    expect([value, reasons.map((r) => r.kind), reasons[0]!.club]).toEqual([47, ['wordKept', 'ambush'], null]);
    expect(reasons[1]!.club).toBe(real.world.clubs.clubs.find((c) => c.id === FOE)!.name);
    expect(honourOfFoe()).toBe('none');
  });

  it('every label is there in both languages', () => {
    for (const t of [itJson, enJson]) {
      expect(Object.keys(t.honourUi.kind).sort()).toEqual([...HONOUR_KINDS].sort());
      expect(Object.keys(t.honourUi.word)).toEqual([...HONOUR_WORDS]);
      expect(Object.keys(t.honourUi.clash).sort()).toEqual(['ambush', 'ambushUnderdog', 'braveFight', 'fairFight', 'outnumbered']);
      expect(Object.keys(t.fanbasesUi.tie.factor.honour).sort()).toEqual(['bad', 'good']);
      expect(Object.keys(t.rivalsMsg.call)).toEqual(['yes', 'no', 'silent', 'helped', 'betrayed']);
    }
  });

  it('a save from before opens and goes on; a call that is open survives the round trip', async () => {
    const world = GameEngine.newGame(5, real, {}, { followedClubId: US }).exportWorld();
    expect(JSON.stringify(world)).not.toContain('"honour"');
    const file = await importSaveFile(await exportSaveFile(createSaveFile(world)));
    const engine = GameEngine.fromWorld(file.world, real);
    for (let i = 0; i < 35; i++) engine.advanceOneDay();
    expect(honourOf(real, ownGroup(engine as { world: World }))).toBeGreaterThanOrEqual(0);

    const { ctx } = friends(callData(), ROLE.groupLeader);
    opened(ctx);
    const back = await importSaveFile(await exportSaveFile(createSaveFile(ctx.world)));
    expect(back.world.diplomacy).toEqual(ctx.world.diplomacy);
  });
});
