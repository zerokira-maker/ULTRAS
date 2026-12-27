/** Measures of the government about the stands (M8, block 10): how they are born and end, where they count, what they change. */
import { describe, expect, it } from 'vitest';
import { addDays, diffDays, month, weekday } from '@/core/date';
import type { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { FACT_KINDS, MEASURE_CAUSES, MEASURE_KINDS, politicsBalanceSchema, type MeasureKind } from '@/data/schemas/politicsBalance';
import { hasTextKey, paramsOfKeys } from '@/data/textCatalog';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { processFollowedMatch } from '@/sim/career/attendance';
import { aboutForbiddenTrip } from '@/sim/career/tasks';
import { stillOn } from '@/sim/curva/common';
import { missingParams, nextMatch } from '@/sim/events/context';
import { prepareEvent, eventDef } from '@/sim/events/engine';
import { conditionsHold } from '@/sim/events/conditions';
import { clubDef } from '@/sim/football/defs';
import { CHRONICLE_NS, pickVariantKey } from '@/sim/football/chronicle';
import { allMatches } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { assignDaspo } from '@/sim/law/justice';
import { endMeasures, outlookOf, politicsWeek, weeklyChance } from '@/sim/politics/decide';
import { daspoFactor, guestsOut, measuresFor, measuresOn, rulesFor } from '@/sim/politics/measures';
import { politicsSystem } from '@/sim/politics/system';
import { regionId } from '@/sim/politics/texts';
import type { Measure } from '@/sim/politics/types';
import { getPoliticsView } from '@/sim/politics/views';
import { changeRivalry, getRivalry } from '@/sim/rivals/relations';
import { supportIndexForMatch, supportTermsFor } from '@/sim/support/index';
import { decidePrescriptions, ensureTripPlan, maxParticipants, setTripPlan } from '@/sim/trips/plan';
import { computePrescriptions } from '@/sim/trips/prescriptions';
import { as, clubData, engineOf, ourMatches, setup, US, worldOf } from './clubHelpers';
import { dataWith, realData, testContext, type TestContext } from './helpers';

const data = realData();
const quiet = clubData();
const cfg = data.balance.politics;
const OURS_REGION = clubDef(data, US).region;

/** A measure as the government would take it, from today unless told otherwise. */
function measure(ctx: TestContext, kind: MeasureKind, more: Partial<Measure> = {}): Measure {
  const { world } = ctx;
  const m: Measure = {
    id: `m-${kind}`,
    kind,
    region: null,
    season: world.season,
    decidedOn: addDays(world.date, -8),
    from: world.date,
    until: addDays(world.date, 365),
    cause: { kind: 'climate' },
    ...more,
  };
  world.politics.measures.push(m);
  return m;
}

/** Always tense, always something happening: measures as often as the limits allow. */
const boiling = dataWith((d) => {
  const p = d.balance.politics;
  p.chance = { ...p.chance, tensionFrom: 0, perPoint: 0.05, max: 1, after: 1 };
  p.facts = { ...p.facts, chance: 1 };
  p.week = { ...p.week, decay: 0 };
});

/** Morning after morning, only the government; the matches of the others are played on paper. */
function weeks(ctx: TestContext, days: number, each: () => void = () => undefined): void {
  for (let i = 0; i < days; i++) {
    ctx.setDate(addDays(ctx.world.date, 1));
    for (const { match } of allMatches(ctx.world))
      if (match.date < ctx.world.date && !match.result) match.result = { home: 1, away: 1, aet: false, pens: null, winnerId: null };
    politicsSystem.onDayStart!(ctx);
    each();
  }
}

const awayMatches = (world: World): Match[] => ourMatches(world, false).filter((m) => !m.neutral);
const other = (world: World, ok: (m: Match) => boolean): Match =>
  [...allMatches(world)].map((l) => l.match).find((m) => m.home !== US && m.away !== US && !m.neutral && ok(m))!;

describe('birth and end', () => {
  it('the numbers are valid, and every kind can be born', () => {
    expect(politicsBalanceSchema.parse(cfg)).toEqual(cfg);
    for (const k of MEASURE_KINDS) {
      expect(MEASURE_CAUSES.some((c) => cfg.kinds[k].weight[c] > 0), k).toBe(true);
      // Four to twelve weeks.
      expect(cfg.kinds[k].weeks.min, k).toBeGreaterThanOrEqual(4);
      expect(cfg.kinds[k].weeks.max, k).toBeLessThanOrEqual(12);
    }
    for (const c of MEASURE_CAUSES) expect(MEASURE_KINDS.some((k) => cfg.kinds[k].weight[c] > 0), c).toBe(true);
  });

  it('announced a week before, in force for the weeks it says, then over: every step is told', () => {
    const ctx = setup(clubData((d) => Object.assign(d.balance, { politics: boiling.balance.politics })));
    const { world } = ctx;
    ctx.setDate('2026-10-01');
    weeks(ctx, 60);
    const m = world.politics.measures[0] ?? world.politics.past[0]!;
    expect(weekday(m.decidedOn)).toBe(cfg.week.day);
    expect(diffDays(m.decidedOn, m.from)).toBe(cfg.week.noticeDays);
    const length = diffDays(m.from, m.until) + 1;
    expect(length % 7).toBe(0);
    expect(length / 7).toBeGreaterThanOrEqual(cfg.kinds[m.kind].weeks.min);
    expect(length / 7).toBeLessThanOrEqual(cfg.kinds[m.kind].weeks.max);
    // Not before, not after.
    for (const [day, on] of [[addDays(m.from, -1), false], [m.from, true], [m.until, true], [addDays(m.until, 1), false]] as const)
      expect(measuresOn(world, day).some((x) => x.id === m.id), day).toBe(on);
    weeks(ctx, 120);
    expect(world.politics.measures.some((x) => x.id === m.id)).toBe(false);
    expect(world.politics.past.some((x) => x.id === m.id)).toBe(true);
    const about = [...world.inbox.filter((x) => x.titleKey.startsWith('inbox.politics.')), ...world.news.filter((x) => x.titleKey.startsWith('news.politics.'))];
    for (const x of about) expect(missingParams(paramsOfKeys(data.text, [x.titleKey, x.bodyKey]), x.params ?? {}), x.bodyKey).toEqual([]);
    expect(about.some((x) => x.titleKey === 'inbox.politics.announced.title')).toBe(true);
    expect(about.some((x) => x.titleKey === 'inbox.politics.ended.title')).toBe(true);
    expect(about.some((x) => x.titleKey.startsWith(`news.politics.start.${m.kind}`))).toBe(true);
    expect(about.some((x) => x.titleKey.startsWith('news.politics.end'))).toBe(true);
  });

  it('trouble between the sectors only where there were away fans', () => {
    let stadium = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const ctx = testContext(dataWith((d) => {
        Object.assign(d.balance, { politics: structuredClone(boiling.balance.politics) });
        d.balance.politics.chance.max = 0;
      }), seed, { followedClubId: US });
      const { world } = ctx;
      ctx.setDate('2026-09-01');
      measure(ctx, 'riskTrips');
      weeks(ctx, 200, () => {
        const last = world.politics.facts.at(-1);
        if (last?.kind !== 'stadium') return;
        const match = [...allMatches(world)].find((l) => l.match.date === last.date && l.match.home === last.home && l.match.away === last.away)!.match;
        expect(guestsOut(world, ctx.data, match), `${last.home}-${last.away}`).toBe(false);
        stadium += 1;
      });
    }
    expect(stadium).toBeGreaterThan(0);
  });

  it('never more than two together or in a season, one ban at most, a pause in between, only in the season of matches', () => {
    const kinds = new Set<MeasureKind>();
    for (let seed = 1; seed <= 12; seed++) {
      const ctx = testContext(boiling, seed, { followedClubId: US });
      const { world } = ctx;
      const all = new Map<string, Measure>();
      weeks(ctx, 330, () => {
        for (const m of world.politics.measures) all.set(m.id, m);
        expect(world.politics.measures.length).toBeLessThanOrEqual(cfg.limits.together);
        // Never all shut: the ban is one, and it ends.
        expect(world.politics.measures.filter((m) => cfg.kinds[m.kind].effects.bans.length > 0).length).toBeLessThanOrEqual(1);
      });
      const taken = [...all.values()];
      expect(taken.length).toBe(cfg.limits.perSeason);
      expect(taken.filter((m) => cfg.kinds[m.kind].effects.bans.length > 0).length).toBeLessThanOrEqual(cfg.limits.bansPerSeason);
      expect(new Set(taken.map((m) => m.kind)).size).toBe(taken.length);
      expect(diffDays(taken[0]!.decidedOn, taken[1]!.decidedOn)).toBeGreaterThanOrEqual(cfg.limits.gapDays);
      for (const m of taken) {
        expect(cfg.week.months).toContain(month(m.decidedOn));
        kinds.add(m.kind);
      }
    }
    expect(kinds.size).toBeGreaterThanOrEqual(5);
  });

  it('a calm season has none, and the risk on the screen is the chance of today', () => {
    const calm = dataWith((d) => {
      const p = d.balance.politics;
      p.facts.chance = 0;
      for (const c of Object.values(p.climate)) c.base = 0;
    });
    const ctx = testContext(calm, 3, { followedClubId: US });
    weeks(ctx, 330);
    expect([...ctx.world.politics.measures, ...ctx.world.politics.past]).toEqual([]);
    expect(outlookOf(ctx.world, calm)).toBe('low');
    ctx.setDate('2026-11-03');
    ctx.world.politics.tension = 60;
    expect(weeklyChance(ctx.world, calm)).toBeGreaterThan(cfg.outlook.high);
    expect(outlookOf(ctx.world, calm)).toBe('high');
    // Two already taken this season: whatever the tension, nothing more.
    measure(ctx, 'zeroPyro');
    measure(ctx, 'tightGates');
    expect(outlookOf(ctx.world, calm)).toBe('low');
  });

  it('a clash of ours stopped by the police raises the tension and is the reason given', () => {
    const ctx = setup(clubData((d) => {
      d.balance.politics.facts.chance = 0;
      d.balance.politics.chance = { ...cfg.chance, tensionFrom: 0, perPoint: 1, max: 1 };
    }));
    const { world } = ctx;
    ctx.setDate('2026-11-03');
    const match = awayMatches(world)[0]!;
    world.clashes.history.push({
      id: 'c1', date: '2026-10-31', resolution: 'police', arrested: 2, context: { opponentClubId: match.home, ground: 'away' },
    } as unknown as World['clashes']['history'][number]);
    politicsWeek(ctx);
    expect(world.politics.facts).toEqual([{ kind: 'ours', date: '2026-10-31', home: match.home, away: US }]);
    expect(world.politics.measures[0]?.cause).toMatchObject({ kind: 'ours', home: match.home, away: US });
    expect(world.inbox.some((m) => m.bodyKey === 'inbox.politics.announced.body.ours')).toBe(true);
  });

  it('the political side of the group and of the protagonist changes nothing', () => {
    const run = (axis: 'far_left' | 'apolitical' | 'far_right') => {
      const ctx = testContext(boiling, 5, { followedClubId: US });
      for (const g of Object.values(ctx.world.groups)) g.ideology = { axis, intensity: axis === 'apolitical' ? 0 : 90 };
      weeks(ctx, 200);
      return ctx.world.politics;
    };
    expect(run('far_left')).toEqual(run('far_right'));
    expect(run('far_left')).toEqual(run('apolitical'));
  });
});

describe('where it counts', () => {
  it('a regional ban shuts the away sectors of that region and no other', () => {
    const ctx = setup(quiet);
    const { world } = ctx;
    measure(ctx, 'regionTrips', { region: OURS_REGION });
    const inside = other(world, (m) => clubDef(data, m.home).region === OURS_REGION);
    const outside = other(world, (m) => clubDef(data, m.home).region !== OURS_REGION);
    expect(guestsOut(world, data, inside)).toBe(true);
    expect(guestsOut(world, data, outside)).toBe(false);
    for (const m of ourMatches(world, true)) expect(guestsOut(world, data, m)).toBe(true);
    for (const m of awayMatches(world)) expect(guestsOut(world, data, m)).toBe(clubDef(data, m.home).region === OURS_REGION);
  });

  it('the national one shuts only the matches between rivals, for us and for everybody else', () => {
    const ctx = setup(quiet);
    const { world } = ctx;
    measure(ctx, 'riskTrips');
    const matches = [...allMatches(world)].map((l) => l.match).filter((m) => !m.neutral);
    for (const m of matches)
      expect(guestsOut(world, data, m), m.id).toBe(['rival', 'hatred'].includes(getRivalry(world, data, m.home, m.away).type));
    const open = awayMatches(world).filter((m) => !guestsOut(world, data, m)).length;
    // A season never becomes a season without trips.
    expect(open).toBeGreaterThan(awayMatches(world).length / 2);
  });

  it('counts for the days of its matches, not for those played before or after', () => {
    const ctx = setup(quiet);
    const { world } = ctx;
    const [first, second, third] = awayMatches(world);
    measure(ctx, 'regionTrips', { region: clubDef(data, second!.home).region, from: addDays(second!.date, -1), until: addDays(second!.date, 1) });
    expect([first, second, third].map((m) => guestsOut(world, data, m!))).toEqual([false, true, false]);
  });

  it('on neutral ground nobody is a guest', () => {
    const ctx = setup(quiet);
    measure(ctx, 'regionTrips', { region: OURS_REGION });
    measure(ctx, 'fewerSeats');
    const m = { ...ourMatches(ctx.world, true)[0]!, neutral: true };
    expect(guestsOut(ctx.world, data, m)).toBe(false);
    expect(rulesFor(ctx.world, data, m)).toMatchObject({ tripShare: 1, homeShare: 1 });
  });
});

describe('what it changes', () => {
  it('a forbidden trip: nobody leaves, nobody pays, and who had paid gets it back', () => {
    const ctx = setup(quiet);
    const { p } = as(ctx, ROLE.cardHolder);
    const { world } = ctx;
    const match = awayMatches(world)[0]!;
    measure(ctx, 'regionTrips', { region: clubDef(data, match.home).region });
    const group = world.groups[p.groupId!]!;
    expect(computePrescriptions(world, quiet, group, match.id, match.home, true)).toMatchObject({
      banned: true, bannedBy: 'regionTrips', measures: [{ kind: 'regionTrips' }],
    });
    ctx.setDate(match.date);
    p.personalMoney = 100;
    p.career.paidAhead = { [match.id]: 30 };
    match.result = { home: 1, away: 0, aet: false, pens: null, winnerId: null };
    const presences = p.attendance.away;
    processFollowedMatch(ctx);
    expect(p.attendance.away).toBe(presences);
    expect(p.personalMoney).toBe(130);
    expect(world.inbox.at(-1)).toMatchObject({ bodyKey: 'trips.msg.missedMeasure.refunded', params: { refunded: 30 } });
  });

  it('fewer seats and the card let fewer people travel, the named ticket and the card empty some steps', () => {
    const ctx = setup(quiet);
    const { world } = ctx;
    const [home, away] = [ourMatches(world, true)[0]!, awayMatches(world)[0]!];
    const present = () => ({ home: supportTermsFor(world, quiet, home, 'home').present, away: supportTermsFor(world, quiet, away, 'away').present });
    const before = present();
    measure(ctx, 'fewerSeats');
    const seats = present();
    expect(seats.away).toBeLessThan(before.away * 0.7);
    expect(seats.home).toBe(before.home);
    world.politics.measures = [];
    measure(ctx, 'namedTickets');
    const named = present();
    expect(named.home).toBeLessThan(before.home);
    expect(named.home).toBeGreaterThan(before.home * 0.8);
    expect(named.away).toBe(before.away);
  });

  it('the same rules for the others: their away fans stay out at our ground, with their index at zero', () => {
    const ctx = setup(quiet);
    const { world } = ctx;
    const match = ourMatches(world, true)[0]!;
    const before = supportIndexForMatch(world, quiet, match);
    expect(before.away).toBeGreaterThan(0);
    measure(ctx, 'regionTrips', { region: OURS_REGION });
    expect(supportIndexForMatch(world, quiet, match)).toEqual({ home: before.home, away: 0 });
  });

  it('longer DASPOs, only while it lasts', () => {
    const months = (harsh: boolean): number => {
      const ctx = setup(quiet);
      if (harsh) measure(ctx, 'harshDaspo');
      expect(daspoFactor(ctx.world, quiet)).toBe(harsh ? cfg.kinds.harshDaspo.effects.daspo : 1);
      const { world } = ctx;
      assignDaspo(ctx, world.protagonistId, { gravity: 0.4, reporting: false }, () => 0.5);
      const d = world.members[world.protagonistId]!.status.daspo!;
      return diffDays(d.from, d.until);
    };
    expect(months(true)).toBeGreaterThan(months(false) * 1.3);
  });

  it('gates and pyro', () => {
    const ctx = setup(quiet);
    const match = ourMatches(ctx.world, true)[0]!;
    measure(ctx, 'tightGates');
    measure(ctx, 'zeroPyro');
    expect(rulesFor(ctx.world, data, match)).toMatchObject({
      ban: null, limits: [], gate: cfg.kinds.tightGates.effects.gate, pyro: cfg.kinds.zeroPyro.effects.pyro,
    });
  });

  it('events about the away fans know when there are none', () => {
    const ctx = setup(quiet);
    const { world } = ctx;
    const match = ourMatches(world, true)[0]!;
    ctx.setDate(match.date);
    const here = () => conditionsHold(ctx, [{ type: 'guests', value: true }], { actors: {}, params: {} } as never);
    expect(here()).toBe(true);
    measure(ctx, 'regionTrips', { region: OURS_REGION });
    expect(here()).toBe(false);
    expect(conditionsHold(ctx, [{ type: 'measure', kinds: ['regionTrips'], match: 'today' }], { actors: {}, params: {} } as never)).toBe(true);
    expect(conditionsHold(ctx, [{ type: 'measure', kinds: ['zeroPyro'] }], { actors: {}, params: {} } as never)).toBe(false);
  });

  it('an event about a measure knows whether it touches us that day', () => {
    const ctx = setup(quiet);
    const { world } = ctx;
    const [home, away] = [ourMatches(world, true)[0]!, awayMatches(world).find((m) => clubDef(data, m.home).region !== OURS_REGION)!];
    const touches = (kind: MeasureKind, date: string): boolean => {
      ctx.setDate(date);
      return conditionsHold(ctx, [{ type: 'measure', kinds: [kind], match: 'today' }], { actors: {}, params: {} } as never);
    };
    // Named tickets only in our region: our home matches, not the trips elsewhere.
    measure(ctx, 'namedTickets', { region: OURS_REGION });
    expect(touches('namedTickets', home.date)).toBe(true);
    expect(touches('namedTickets', away.date)).toBe(false);
    // Fewer seats everywhere: only who travels.
    measure(ctx, 'fewerSeats');
    expect(touches('fewerSeats', home.date)).toBe(false);
    expect(touches('fewerSeats', away.date)).toBe(true);
    expect(measuresFor(world, data, away).map((m) => m.kind)).toEqual(['fewerSeats']);
  });

  it('a trip already allowed is stopped when the two fanbases become rivals under the ban on rivals', () => {
    const ctx = setup(quiet);
    as(ctx, ROLE.groupLeader);
    const { world } = ctx;
    const match = awayMatches(world).find((m) => getRivalry(world, data, US, m.home).type === 'neutral')!;
    ctx.setDate(addDays(match.date, -2));
    // The questura has its say, and does not forbid it.
    const open = dataWith((d) => {
      Object.assign(d.balance, { politics: quiet.balance.politics });
      Object.assign(d.balance.trips.prescriptions.totalBan, { base: 0, perHostility: 0, heatWeight: 0 });
    });
    const free: TestContext = Object.assign(ctx, { data: open });
    measure(free, 'riskTrips');
    ensureTripPlan(free, match.id);
    decidePrescriptions(free, match.id);
    expect(world.matchdayPlans[match.id]!.travel).toMatchObject({ status: 'planned', prescriptions: { decided: true } });
    for (let i = 0; i < 3; i++) changeRivalry(world, data, US, match.home, 'bannerStolen');
    expect(['rival', 'hatred']).toContain(getRivalry(world, data, US, match.home).type);
    decidePrescriptions(free, match.id);
    expect(world.matchdayPlans[match.id]!.travel).toMatchObject({ status: 'banned', prescriptions: { bannedBy: 'riskTrips' } });
    expect(world.inbox.at(-1)!.bodyKey).toBe('trips.msg.banned.byMeasure');
  });

  it('who has chosen how many leave is told when a measure lets fewer of them go', () => {
    const ctx = setup(quiet);
    const { group } = as(ctx, ROLE.groupLeader);
    const { world } = ctx;
    const match = awayMatches(world)[0]!;
    ctx.setDate(addDays(match.date, -10));
    const own = ensureTripPlan(ctx, match.id)!;
    const all = maxParticipants(world, quiet, group, own.transport!, match.home, own.prescriptions);
    expect(setTripPlan(ctx, match.id, own.transport, all)).toEqual({ ok: true });
    const travel = world.matchdayPlans[match.id]!.travel!;
    measure(ctx, 'fewerSeats');
    decidePrescriptions(ctx, match.id);
    const now = world.matchdayPlans[match.id]!.travel!;
    expect(now.participants).toBeLessThan(travel.participants);
    const told = () => world.inbox.filter((m) => m.bodyKey === 'trips.msg.cut.body');
    expect(told()).toMatchObject([{ params: { before: travel.participants, participants: now.participants } }]);
    decidePrescriptions(ctx, match.id);
    expect(told()).toHaveLength(1);
  });

  it('nobody is given work, and nothing is decided together, for a trip that is forbidden', () => {
    const ctx = setup(data);
    as(ctx, ROLE.cardHolder);
    const { world } = ctx;
    const match = awayMatches(world).find((m) => nextMatch(Object.assign(world, { date: addDays(m.date, -2) }), data)?.matchId === m.id)!;
    ctx.setDate(addDays(match.date, -2));
    const tasks = data.tasks.filter((t) => t.conditions.some((c) => c.type === 'hasNextMatch'));
    expect(tasks.some((t) => !aboutForbiddenTrip(ctx, t))).toBe(true);
    expect(stillOn(world, data, { matchId: match.id, kind: 'support' } as never)).toBe(true);
    measure(ctx, 'regionTrips', { region: clubDef(data, match.home).region });
    const left = tasks.filter((t) => !aboutForbiddenTrip(ctx, t));
    expect(left.every((t) => t.conditions.some((c) => c.type === 'hasNextMatch' && c.home === true))).toBe(true);
    expect(stillOn(world, data, { matchId: match.id, kind: 'support' } as never)).toBe(false);
  });

  it('no event of the stand on the day of a forbidden trip of ours', () => {
    const ctx = { ...setup(data), data };
    as(ctx, ROLE.cardHolder);
    const { world } = ctx;
    const match = awayMatches(world)[0]!;
    ctx.setDate(match.date);
    const stand = data.events.filter((e) => e.conditions.some((c) => c.type === 'matchday' && c.value) && e.phase !== 'chain');
    const possible = () => stand.filter((e) => prepareEvent(ctx, eventDef(data, e.id)!)).map((e) => e.id);
    expect(possible().length).toBeGreaterThan(0);
    measure(ctx, 'regionTrips', { region: clubDef(data, match.home).region });
    expect(possible()).toEqual(['gov-away-ban']);
  });

  it('nobody offers a seat, or gets ready, for a trip that is already forbidden', () => {
    const about = ['away-trip-offer', 'msg-matchday-next-opponent', 'news-choreo-prep', 'news-security-plan', 'purse-empty-pockets'];
    const ctx = setup(data);
    const { world } = ctx;
    const match = awayMatches(world).find((m) => nextMatch(Object.assign(world, { date: addDays(m.date, -2) }), data)?.matchId === m.id)!;
    ctx.setDate(addDays(match.date, -2));
    // Only what they say of the guests: the other conditions are not about the trip.
    const says = (id: string): boolean => {
      const own = eventDef(data, id)!.conditions.filter((c) => c.type === 'guests' || c.type === 'any');
      expect(own.length, id).toBe(1);
      return conditionsHold(ctx, own, { actors: {}, params: {} } as never);
    };
    expect(about.filter(says)).toEqual(about);
    measure(ctx, 'regionTrips', { region: clubDef(data, match.home).region });
    expect(about.filter(says)).toEqual([]);
  });
});

describe('commentary with an empty away sector', () => {
  const { absent } = data.balance.chronicle;
  const families = Object.keys(data.text.variants).filter((f) => f.startsWith(`${CHRONICLE_NS}.`));
  const named = (key: string) => key.slice(CHRONICLE_NS.length + 1);

  it.each(['ours', 'theirs'] as const)('the lines about %s exist, and every family still has one to tell', (who) => {
    for (const line of absent[who]) expect(hasTextKey(data.text, `${CHRONICLE_NS}.${line}`), line).toBe(true);
    // Not told at all when the away sector is empty (colour of the curva that is not there).
    const left = families.filter((f) => {
      const n = data.text.variants[f]!;
      return n > 1 && Array.from({ length: n }, (_, i) => `${named(f)}.v${i + 1}`).every((v) => absent[who].includes(v));
    });
    expect(left).toEqual([]);
  });

  it.each([['away', 'ours'], ['home', 'theirs']] as const)('we play %s: no line about %s', (followedSide, who) => {
    const ctx = { matchId: 'm1', text: data.text, cfg: data.balance.chronicle, followedSide, guestsOut: true };
    for (const f of families) {
      const memory = {};
      for (let seq = 0; seq < 40; seq++) expect(absent[who]).not.toContain(named(pickVariantKey(ctx, f, seq, memory)));
    }
  });

  it('nobody in the away sector: its barometer stays at zero for the whole match, live too', () => {
    const ctx = setup(clubData((d) => void (d.balance.politics.facts.chance = 0)));
    const match = ourMatches(ctx.world, true)[0]!;
    measure(ctx, 'regionTrips', { region: OURS_REGION });
    const engine = engineOf(ctx);
    for (let i = 0; i < 120 && engine.world.date <= match.date; i++) engine.advanceOneDay();
    const report = worldOf(engine).matchReports.find((r) => r.matchId === match.id);
    expect(report).toMatchObject({ guestsOut: true, barometer: { away: 0 }, support: { away: 0 } });
    expect(report!.barometer.home).toBeGreaterThan(0);
  });
});

describe('screen', () => {
  it('says what, where, until when, why and which matches of ours', () => {
    const ctx = setup(quiet);
    const { world } = ctx;
    const match = awayMatches(world).find((m) => clubDef(data, m.home).region !== OURS_REGION)!;
    const region = clubDef(data, match.home).region;
    const fact = other(world, () => true);
    measure(ctx, 'regionTrips', { region, cause: { kind: 'clash', date: fact.date, home: fact.home, away: fact.away } });
    const view = getPoliticsView(world, data);
    expect(view.measures).toHaveLength(1);
    const [m] = view.measures;
    expect(m).toMatchObject({
      kind: 'regionTrips', whereKey: `region.${regionId(region)}`, started: true, cause: { kind: 'clash', home: clubDef(data, fact.home).name },
    });
    expect(m!.bans).toBe(true);
    expect(m!.matches.map((x) => x.matchId)).toContain(match.id);
    expect(m!.matches.every((x) => !x.home)).toBe(true);
  });

  it('every region of the clubs has its name', () => {
    const { text } = data;
    for (const region of new Set(data.world.clubs.clubs.map((c) => c.region)))
      expect(hasTextKey(text, `region.${regionId(region)}`), region).toBe(true);
    for (const k of FACT_KINDS) expect(paramsOfKeys(text, [`politics.why.${k}`]).sort()).toEqual(['away', 'date', 'home']);
  });
});

describe('saves', () => {
  const played = (engine: GameEngine, days: number): World => {
    for (let i = 0; i < days; i++) engine.advanceOneDay();
    return worldOf(engine);
  };

  it('same seed same story; a saved game goes on the same way', async () => {
    const hot: GameData = clubData((d) => Object.assign(d.balance, { politics: boiling.balance.politics }));
    const start = () => {
      const ctx = setup(hot);
      ctx.setDate('2026-10-05');
      return engineOf(ctx);
    };
    const [a, b] = [start(), start()];
    const first = played(a, 60);
    expect(first.politics.measures.length + first.politics.past.length).toBeGreaterThan(0);
    expect(played(b, 60)).toEqual(first);
    const file = await importSaveFile(await exportSaveFile(createSaveFile(a.exportWorld())));
    const loaded = engineOf({ world: file.world, data: hot } as TestContext);
    for (const e of [a, loaded]) played(e, 30);
    expect(worldOf(loaded).politics).toEqual(worldOf(a).politics);
    expect(loaded.stateHash()).toBe(a.stateHash());

    const broken = structuredClone(createSaveFile(a.exportWorld())) as unknown as { world: { politics?: unknown } };
    delete broken.world.politics;
    expect(() => parseSaveFile(broken)).toThrow(/politics/);
  });

  it('nothing happens to a measure that has ended', () => {
    const ctx = setup(quiet);
    measure(ctx, 'fewerSeats', { until: addDays(ctx.world.date, -1) });
    endMeasures(ctx);
    expect(ctx.world.politics.measures).toEqual([]);
    expect(ctx.world.politics.past).toHaveLength(1);
    endMeasures(ctx);
    expect(ctx.world.politics.past).toHaveLength(1);
  });
});
