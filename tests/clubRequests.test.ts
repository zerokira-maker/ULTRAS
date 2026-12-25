/** Requests to the club and talks with the SLO (M7, block 5). */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { ROLE } from '@/data/schemas/content';
import { REQUEST_KINDS } from '@/data/schemas/clubBalance';
import { matchCost } from '@/sim/career/attendance';
import { agreementsOf, breachAgreements, grantAgreement } from '@/sim/club/agreements';
import { requestOdds } from '@/sim/club/requests';
import { clubSystem } from '@/sim/club/system';
import { getClubAffairs } from '@/sim/club/views';
import { choreographyOdds } from '@/sim/support/choreography';
import { emptyPlan } from '@/sim/support/planBase';
import { getMatchdayPlanView } from '@/sim/support/views';
import { ticketPrice } from '@/sim/trips/plan';
import { affairs, as, clubData, days, error, ourMatches, relation, send, setRelation, setup, told } from './clubHelpers';

const plain = clubData((d) => void Object.assign(d.balance.club.president, { base: 0, perYear: 0 }));
const cfg = plain.balance.club;
const answer = (yes: boolean) =>
  clubData((d) => {
    Object.assign(d.balance.club.president, { base: 0, perYear: 0 });
    for (const kind of REQUEST_KINDS) d.balance.club.requests.base[kind] = yes ? 50 : -50;
    d.balance.club.talk.base = yes ? 50 : -50;
  });
const INSTITUTIONS = 'institutional-relations-head';

describe('who speaks with the club', () => {
  it('members and the unaffiliated do not, the institutional head, the vice leader and the leader do', () => {
    const ctx = setup(plain);
    expect(send(ctx, 'askClub', { kind: 'storage' })).toEqual(error('notMember'));
    as(ctx, 'card-holder');
    expect(send(ctx, 'askClub', { kind: 'storage' })).toEqual(error('role'));
    expect(send(ctx, 'talkToSlo')).toEqual(error('role'));
    for (const role of [INSTITUTIONS, ROLE.viceLeader, ROLE.groupLeader]) {
      const other = setup(plain);
      as(other, role);
      expect(send(other, 'askClub', { kind: 'storage' }), role).toEqual({ ok: true });
    }
  });
});

describe('requests', () => {
  it('the chance grows with the relation and falls with sanctions', () => {
    const ctx = setup(plain);
    const { p, group } = as(ctx, ROLE.groupLeader);
    for (const kind of REQUEST_KINDS) {
      const odds = [-80, 0, 80].map((r) => {
        setRelation(ctx, group, r);
        return requestOdds(ctx.world, plain, kind, group.id, p.id);
      });
      expect(odds, kind).toEqual([...odds].sort((a, b) => a - b));
      expect(odds[2]! - odds[0]!, kind).toBeGreaterThan(0.2);
    }
    const before = requestOdds(ctx.world, plain, 'storage', group.id, p.id);
    ctx.world.clubs[ctx.world.followedClubId]!.sanctions.push({ id: 's', date: ctx.world.date, kind: 'fine', amount: 1, matches: 0 });
    expect(requestOdds(ctx.world, plain, 'storage', group.id, p.id)).toBeLessThan(before);
  });

  it('one at a time; the yes lasts until June 30, then a pause', () => {
    const ctx = setup(answer(true));
    const { group } = as(ctx, ROLE.groupLeader);
    expect(send(ctx, 'askClub', { kind: 'storage' })).toEqual({ ok: true });
    expect(send(ctx, 'askClub', { kind: 'banners' })).toEqual(error('waiting'));
    const { dueOn, askedOn } = affairs(ctx).request!;
    expect(dueOn >= addDays(askedOn, cfg.requests.answerDays.min)).toBe(true);
    expect(dueOn <= addDays(askedOn, cfg.requests.answerDays.max)).toBe(true);
    const before = relation(ctx, group);
    while (ctx.world.date < dueOn) days(ctx, 1);
    expect(affairs(ctx).request).toBeNull();
    const [agreement] = affairs(ctx).agreements;
    expect(agreement).toMatchObject({ kind: 'storage', groupId: group.id });
    expect(agreement!.until).toBe(`${ctx.world.season + 1}-06-30`);
    expect(relation(ctx, group)).toBe(before + cfg.requests.granted.relation);
    expect(told(ctx)).toEqual(['asked.storage', 'yes.storage']);
    expect(send(ctx, 'askClub', { kind: 'storage' })).toEqual(error('active'));
    expect(send(ctx, 'askClub', { kind: 'banners' })).toEqual(error('pause'));
    days(ctx, cfg.requests.pauseDays);
    expect(send(ctx, 'askClub', { kind: 'banners' })).toEqual({ ok: true });

    ctx.setDate(agreement!.until);
    expect(agreementsOf(ctx.world, group.id).map((a) => a.kind)).toContain('storage');
    clubSystem.onSeasonEnd!(ctx);
    expect(agreementsOf(ctx.world, group.id)).toEqual([]);
  });

  it('a yes at the end of the season is for the next one', () => {
    const ctx = setup(answer(true));
    const { group } = as(ctx, ROLE.groupLeader);
    const end = `${ctx.world.season + 1}-06-30`;
    const until = (date: string, kind: 'storage' | 'banners') => {
      ctx.setDate(date);
      return grantAgreement(ctx.world, ctx.data, group.id, kind).until;
    };
    expect(until(addDays(end, -cfg.agreements.nextSeasonFrom - 1), 'storage')).toBe(end);
    expect(until(addDays(end, -cfg.agreements.nextSeasonFrom), 'banners')).toBe(`${ctx.world.season + 2}-06-30`);
    ctx.setDate(end);
    expect(agreementsOf(ctx.world, group.id)).toHaveLength(2);
    clubSystem.onSeasonEnd!(ctx);
    expect(agreementsOf(ctx.world, group.id).map((a) => a.kind)).toEqual(['banners']);
  });

  it('after a no the same request rests longer than the others', () => {
    const ctx = setup(answer(false));
    const { group } = as(ctx, ROLE.groupLeader);
    send(ctx, 'askClub', { kind: 'storage' });
    const before = relation(ctx, group);
    days(ctx, cfg.requests.answerDays.max);
    expect(affairs(ctx).agreements).toEqual([]);
    expect(relation(ctx, group)).toBe(before + cfg.requests.refused.relation);
    expect(told(ctx)).toEqual(['asked.storage', 'no.storage']);
    days(ctx, cfg.requests.pauseDays);
    expect(send(ctx, 'askClub', { kind: 'storage' })).toEqual(error('rest'));
    days(ctx, cfg.requests.restDays);
    expect(send(ctx, 'askClub', { kind: 'storage' })).toEqual({ ok: true });
  });

  it('a breach takes agreements back and says it', () => {
    const ctx = setup(clubData((d) => void (d.balance.club.agreements.breach.closure = 1)));
    const { group } = as(ctx, ROLE.groupLeader);
    affairs(ctx).agreements = (['tickets', 'banners'] as const).map((kind) => ({
      kind,
      groupId: group.id,
      since: ctx.world.date,
      until: '2999-06-30',
    }));
    breachAgreements(ctx, group.id, 'closure', 'm1');
    expect(affairs(ctx).agreements).toEqual([]);
    expect(told(ctx)).toEqual(['withdrawn', 'withdrawn']);
  });
});

describe('what an agreement gives', () => {
  it('tickets, storage, choreography', () => {
    const ctx = setup(plain);
    const { world } = ctx;
    const { p, group } = as(ctx, ROLE.groupLeader);
    group.treasury = 1e6;
    setRelation(ctx, group, -90);
    const home = ourMatches(world, true)[0]!;
    ctx.setDate(addDays(home.date, -10));
    const host = ourMatches(world, false)[0]!.home;
    const def = plain.content.choreographies.choreographies.find((c) => c.authorization === 'club' && c.prepDays > 2)!;
    const odds = () =>
      choreographyOdds(world, plain, home, { ...emptyPlan(world, home.id), choreographyId: def.id, choreographySetOn: world.date }, def, 500);
    const shown = () => getMatchdayPlanView(world, plain, home.id).choreographies.find((c) => c.id === def.id)!;
    const before = { cost: matchCost(world, plain, p, home), away: ticketPrice(world, plain, host), odds: odds(), shown: shown() };
    const give = (kind: 'tickets' | 'storage' | 'choreography') =>
      affairs(ctx).agreements.push({ kind, groupId: group.id, since: world.date, until: '2999-06-30' });
    give('tickets');
    expect(matchCost(world, plain, p, home)).toBeCloseTo(before.cost * cfg.agreements.tickets.home, 0);
    expect(matchCost(world, plain, p, home)).toBeLessThan(before.cost);
    expect(ticketPrice(world, plain, host)).toBeCloseTo(before.away * cfg.agreements.tickets.away, 0);
    give('storage');
    expect(odds().cost).toBeLessThan(before.odds.cost);
    expect(shown().prepDays).toBe(Math.ceil(def.prepDays * cfg.agreements.storage.prepDays));
    expect(shown().readyBy > before.shown.readyBy).toBe(true);
    give('choreography');
    expect(before.odds.pAuthorized).toBeLessThan(1);
    expect(odds().pAuthorized).toBe(1);
  });
});

describe('a frank word with the SLO', () => {
  it('only while the relation is bad, with a pause', () => {
    const ctx = setup(answer(true));
    const { group } = as(ctx, ROLE.viceLeader);
    setRelation(ctx, group, 10);
    expect(send(ctx, 'talkToSlo')).toEqual(error('notNeeded'));
    setRelation(ctx, group, -30);
    const respect = group.stats.respect;
    expect(send(ctx, 'talkToSlo')).toEqual({ ok: true });
    expect(relation(ctx, group)).toBe(-30 + cfg.talk.success);
    expect(group.stats.respect).toBeCloseTo(respect + cfg.talk.respect, 1);
    expect(told(ctx)).toEqual(['talk.yes']);
    expect(send(ctx, 'talkToSlo')).toEqual(error('talkPause'));
    const bad = setup(answer(false));
    const other = as(bad, ROLE.viceLeader).group;
    setRelation(bad, other, -30);
    send(bad, 'talkToSlo');
    expect(relation(bad, other)).toBe(-30 + cfg.talk.failure);
  });
});

describe('the view', () => {
  it('works on a save that never had the club affairs, without touching it', () => {
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    const known = getClubAffairs(ctx.world, plain);
    delete ctx.world.clubAffairs;
    const before = JSON.stringify(ctx.world);
    const view = getClubAffairs(ctx.world, plain);
    expect(JSON.stringify(ctx.world)).toBe(before);
    expect(view.slo.name).toBe(known.slo.name);
    days(ctx, 1);
    expect(getClubAffairs(ctx.world, plain).slo.name).toBe(known.slo.name);
    expect(view.speaks && view.leads).toBe(true);
    expect(view.requests.map((r) => r.blockedKey)).toEqual([null, null, null, null]);
  });
});
