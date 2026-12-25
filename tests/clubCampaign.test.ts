/** Campaigns against coach and president, change of president (M7, block 5). */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { Rng } from '@/core/rng';
import { ROLE } from '@/data/schemas/content';
import { campaignNeed, pressedCoach, protestFatigue, recordProtest } from '@/sim/club/campaign';
import { answerCampaignVote } from '@/sim/club/npc';
import { clubSystem } from '@/sim/club/system';
import { getClubAffairs } from '@/sim/club/views';
import { resolveDecision } from '@/sim/events/engine';
import { evaluateCoaches } from '@/sim/football/coach';
import { computeStandings, standingsSalt } from '@/sim/football/standings';
import { getProtagonist } from '@/sim/members/people';
import { settleMatchday } from '@/sim/support/matchday';
import { emptyPlan } from '@/sim/support/planBase';
import type { TestContext } from './helpers';
import { affairs, as, clubData, days, error, ourMatches, playRounds, relation, send, setRelation, setup, told, US } from './clubHelpers';

const plain = clubData();
const cfg = plain.balance.club.campaign;

/** Leader of his group after 12 rounds, all lost (or won). */
function led(data = plain, ours: 'win' | 'loss' = 'loss') {
  const ctx = setup(data);
  const { p, group } = as(ctx, ROLE.groupLeader);
  playRounds(ctx, 12, ours);
  return { ctx, p, group };
}
const start = (ctx: TestContext, target: 'coach' | 'president' = 'coach') => send(ctx, 'startCampaign', { target });

describe('starting and ending', () => {
  it('the leader alone, from minRounds rounds on, one at a time', () => {
    const early = setup(plain);
    expect(start(early)).toEqual(error('notMember'));
    as(early, ROLE.viceLeader);
    expect(start(early)).toEqual(error('leaderOnly'));
    const fresh = setup(plain);
    as(fresh, ROLE.groupLeader);
    expect(start(fresh)).toEqual(error('tooEarly'));

    const { ctx, group } = led();
    expect(start(ctx)).toEqual({ ok: true });
    expect(told(ctx)).toEqual(['campaign.start.coach']);
    expect(start(ctx, 'president')).toEqual(error('campaignOn'));
    const respect = group.stats.respect;
    expect(send(ctx, 'endCampaign')).toEqual({ ok: true });
    expect(group.stats.respect).toBe(respect);
    expect(start(ctx)).toEqual(error('campaignPause'));
    expect(send(ctx, 'endCampaign')).toEqual(error('noCampaign'));
  });

  it('without an act it goes out by itself and costs respect', () => {
    const { ctx, group } = led();
    start(ctx);
    const respect = group.stats.respect;
    const missed = ourMatches(ctx.world, true).find((m) => m.date > ctx.world.date)!;
    while (ctx.world.date < addDays(missed.date, cfg.idleDays - 1)) days(ctx, 1);
    expect(affairs(ctx).campaign).not.toBeNull();
    days(ctx, 1);
    expect(affairs(ctx).campaign).toBeNull();
    expect(group.stats.respect).toBeCloseTo(respect + cfg.idle, 1);
    expect(told(ctx).at(-1)).toBe('campaign.idle');
  });

  it('the days without a home match to protest at do not count', () => {
    const { ctx } = led();
    start(ctx);
    const home = ourMatches(ctx.world, true).filter((m) => m.date > ctx.world.date);
    // A long break, then the sector closed: nobody could do anything.
    for (const m of home.slice(1)) m.date = addDays(m.date, 200);
    affairs(ctx).closure = { sanctionId: 's', matchId: home[0]!.id, left: 1, choice: 'home', attends: null };
    ctx.world.matchdayPlans[home[0]!.id] = {
      ...emptyPlan(ctx.world, home[0]!.id),
      prematch: { choreography: null, banners: [], delayed: false, setlist: [], carried: [], closed: 'home' },
    };
    days(ctx, cfg.idleDays * 2);
    expect(affairs(ctx).campaign).not.toBeNull();
    expect(told(ctx)).not.toContain('campaign.idle');
  });

  describe('at the end of the season', () => {
    /** Everything played, the last act long ago; `stale`: it has lasted too long. */
    const finished = (stale = false, data = plain) => {
      const run = led(data);
      start(run.ctx);
      playRounds(run.ctx, 99);
      const c = affairs(run.ctx).campaign!;
      c.lastActOn = addDays(run.ctx.world.date, -3);
      c.since = addDays(run.ctx.world.date, stale ? -cfg.staleDays - 5 : -10);
      return run;
    };

    it('stays open when there is nothing left to play, then ends without a price', () => {
      for (const stale of [false, true]) {
        const { ctx, group } = finished(stale);
        days(ctx, cfg.idleDays + 5);
        expect(affairs(ctx).campaign).not.toBeNull();
        const respect = group.stats.respect;
        clubSystem.onSeasonEnd!(ctx);
        expect(affairs(ctx).campaign).toBeNull();
        expect(told(ctx).at(-1)).toBe('campaign.end');
        expect(told(ctx)).not.toContain('campaign.idle');
        expect(group.stats.respect).toBeCloseTo(respect + (stale ? cfg.idle : 0), 1);
      }
    });

    it('is won when the president leaves that very day', () => {
      const { ctx } = finished(
        false,
        clubData((d) => void Object.assign(d.balance.club.president, { base: 1, max: 1 })),
      );
      Object.assign(affairs(ctx).campaign!, { target: 'president', pressure: cfg.wonPressure });
      clubSystem.onSeasonEnd!(ctx);
      expect(affairs(ctx).campaign).toBeNull();
      expect(told(ctx)).toContain('campaign.won.president');
      expect(told(ctx)).not.toContain('campaign.end');
    });

    it('a vote in progress is dropped in silence', () => {
      const { ctx } = finished();
      affairs(ctx).campaign!.stage = 'vote';
      const before = told(ctx).length;
      clubSystem.onSeasonEnd!(ctx);
      expect(affairs(ctx).campaign).toBeNull();
      expect(told(ctx)).toHaveLength(before);
    });
  });

  it('a campaign against the president blocks the requests', () => {
    const { ctx } = led();
    start(ctx, 'president');
    expect(send(ctx, 'askClub', { kind: 'storage' })).toEqual(error('presidentCampaign'));
  });
});

describe('pressure', () => {
  it('protests, banners and pickets raise it, weeks take it away', () => {
    const { ctx, group } = led();
    start(ctx);
    const match = ourMatches(ctx.world)[12]!;
    recordProtest(ctx, group, match.id, { planned: 'strike', banners: 1, points: 2 });
    const after = affairs(ctx).campaign!.pressure;
    const extra = cfg.banner + 2 * cfg.protestPoint;
    expect(after).toBeGreaterThanOrEqual(cfg.protest.strike * cfg.minWeight + extra - 0.1);
    expect(after).toBeLessThanOrEqual(cfg.protest.strike + extra);
    const rel = relation(ctx, group);
    expect(send(ctx, 'picketClub')).toEqual({ ok: true });
    expect(affairs(ctx).campaign!.pressure).toBeCloseTo(after + cfg.picket.pressure, 5);
    expect(relation(ctx, group)).toBe(rel + cfg.picket.relation);
    expect(send(ctx, 'picketClub')).toEqual(error('picketPause'));
    const high = affairs(ctx).campaign!.pressure;
    clubSystem.onWeekEnd!(ctx);
    expect(affairs(ctx).campaign!.pressure).toBeCloseTo(high * (1 - cfg.decay), 1);
  });

  it('no campaign: a protest changes no pressure, but the curva gets tired of protesting', () => {
    const { ctx, group } = led();
    recordProtest(ctx, group, ourMatches(ctx.world)[12]!.id, { planned: 'silence', banners: 0, points: 0 });
    expect(affairs(ctx).campaign).toBeNull();
    const factors = Array.from({ length: cfg.fatigue.free + 1 }, () => {
      days(ctx, 7);
      return protestFatigue(ctx).factor;
    });
    expect(factors).toEqual([...Array.from({ length: cfg.fatigue.free }, () => 1), cfg.fatigue.factor]);
    days(ctx, cfg.fatigue.days + 1);
    expect(protestFatigue(ctx).factor).toBe(1);
  });

  it('results decide whether the club listens; the chance stays limited', () => {
    const bad = led();
    const good = led(plain, 'win');
    expect(campaignNeed(bad.ctx.world, plain)).toBeGreaterThan(campaignNeed(good.ctx.world, plain));
    expect(pressedCoach(bad.ctx.world, plain)).toBeNull();
    start(bad.ctx);
    affairs(bad.ctx).campaign!.pressure = 100;
    for (const patience of [1, 10, 20]) {
      bad.ctx.world.clubs[US]!.president.character.patience = patience;
      const p = pressedCoach(bad.ctx.world, plain)!.chance;
      expect(p).toBeGreaterThan(0);
      expect(p).toBeLessThanOrEqual((cfg.coach.max * 20) / 11 + 1e-9);
    }
  });

  it('month end: relation, and respect when nothing justifies it', () => {
    const { ctx, group } = led(clubData((d) => void (d.balance.club.campaign.needOffset = -50)));
    start(ctx);
    const respect = group.stats.respect;
    const rel = relation(ctx, group);
    clubSystem.onMonthEnd!(ctx);
    expect(relation(ctx, group)).toBeLessThan(rel);
    expect(group.stats.respect).toBeCloseTo(respect + cfg.unneeded, 1);
  });

  it('too long: it wears the group out, and closing it costs like an idle one', () => {
    const { ctx, group } = led();
    start(ctx);
    for (let i = 0; i < cfg.staleDays; i++) {
      affairs(ctx).campaign!.lastActOn = ctx.world.date;
      days(ctx, 1);
    }
    expect(told(ctx).filter((n) => n === 'campaign.stale')).toHaveLength(1);
    expect(getClubAffairs(ctx.world, plain).campaign.current!.stale).toBe(true);
    const cohesion = group.stats.cohesion;
    clubSystem.onMonthEnd!(ctx);
    expect(group.stats.cohesion).toBeCloseTo(cohesion + cfg.stale.cohesion, 1);
    const respect = group.stats.respect;
    send(ctx, 'endCampaign');
    expect(group.stats.respect).toBeCloseTo(respect + cfg.idle, 1);
  });
});

describe('the coach', () => {
  it('goes thanks to the pressure without moving the draws of the other clubs', () => {
    const rule = { base: 0, perPositionGap: 0.05, gapThreshold: 1, max: 0.5 };
    const run = (chance: number) => {
      const { ctx } = led();
      const rng = Rng.fromSeed(3);
      const t = ctx.world.football.leagues.flatMap((l) => l.tables).find((x) => x.clubIds.includes(US))!;
      const standings = computeStandings(t, plain.balance.football, standingsSalt(ctx.world.seed, ctx.world.football.season, t.id));
      // Our own gap gives nothing: only the pressure can send him away.
      ctx.world.clubs[US]!.president.character.patience = 21;
      const changes = evaluateCoaches(ctx.world, plain, rng, t, standings, rule, chance > 0 ? { clubId: US, chance } : null);
      return { changes, state: rng.getState() };
    };
    const calm = run(0);
    const pressed = run(1);
    expect(calm.changes.some((c) => c.clubId === US)).toBe(false);
    expect(pressed.changes.some((c) => c.clubId === US)).toBe(true);
    expect(pressed.state).toEqual(calm.state);
    const names = (r: typeof calm) => r.changes.filter((c) => c.clubId !== US).map((c) => c.newCoach.lastName);
    expect(names(pressed)).toEqual(names(calm));
  });

  it('won when the pressure was real, else the campaign just ends', () => {
    for (const pressure of [cfg.wonPressure, cfg.wonPressure - 1]) {
      const { ctx, group } = led();
      clubSystem.init!(ctx);
      start(ctx);
      affairs(ctx).campaign!.pressure = pressure;
      const respect = group.stats.respect;
      const { coach } = ctx.world.clubs[US]!;
      const oldName = `${coach.firstName} ${coach.lastName}`;
      ctx.bus.emit('football:coachSacked', { clubId: US, oldCoachId: coach.id, newCoachId: 'x', oldName });
      expect(affairs(ctx).campaign).toBeNull();
      const won = pressure >= cfg.wonPressure;
      expect(group.stats.respect).toBeCloseTo(respect + (won ? cfg.won.respect : 0), 1);
      expect(told(ctx).at(-1)).toBe(won ? 'campaign.won.coach' : 'campaign.end');
      expect(affairs(ctx).story.map((e) => e.kind)).toEqual(['campaign', 'coachGone', 'campaignOver']);
      expect(affairs(ctx).nextCampaignOn).toBe(addDays(ctx.world.date, cfg.restDays));
    }
  });
});

describe('the president', () => {
  it('may leave at month end under pressure: relations soften, agreements are at risk', () => {
    const data = clubData((d) => {
      d.balance.club.campaign.president.max = 1;
      d.balance.club.campaign.needOffset = 100;
      d.balance.club.president.dropAgreement = 1;
      d.balance.club.slo.withPresident = 1;
    });
    const { ctx, group } = led(data);
    start(ctx, 'president');
    affairs(ctx).campaign!.pressure = 100;
    const club = ctx.world.clubs[US]!;
    club.president.character.patience = 1;
    const old = club.president;
    const slo = affairs(ctx).slo;
    setRelation(ctx, group, -40);
    affairs(ctx).agreements.push({ kind: 'banners', groupId: group.id, since: ctx.world.date, until: '2999-06-30' });
    clubSystem.onMonthEnd!(ctx);
    expect(club.president.id).not.toBe(old.id);
    expect(club.president.appointedOn).toBe(ctx.world.date);
    expect(relation(ctx, group)).toBeGreaterThan(-40);
    expect(affairs(ctx).agreements).toEqual([]);
    expect(affairs(ctx).slo.id).not.toBe(slo.id);
    expect(told(ctx)).toEqual(expect.arrayContaining(['president.new', 'campaign.won.president', 'withdrawn', 'slo.new']));
    expect(getClubAffairs(ctx.world, data).president.since).toBe(ctx.world.date);
  });

  it('turnover at season end: the oldest go, only the person changes elsewhere', () => {
    const data = clubData((d) => {
      Object.assign(d.balance.club.president, { base: 0, fromAge: 80, perYear: 1, max: 1 });
      d.balance.club.slo.leaves = 0;
    });
    const ctx = setup(data);
    const clubs = Object.values(ctx.world.clubs);
    clubs.forEach((c, i) => (c.president.age = i % 2 === 0 && c.id !== US ? 90 : 50));
    const before = clubs.map((c) => ({ id: c.president.id, old: c.president.age === 90 }));
    const state = ctx.rng.getState();
    clubSystem.onSeasonEnd!(ctx);
    clubs.forEach((c, i) => expect(c.president.id !== before[i]!.id, c.id).toBe(before[i]!.old));
    expect(ctx.rng.getState()).toEqual(state);
    expect(told(ctx)).toEqual([]);
  });
});

describe('the group without the protagonist at its head', () => {
  const eager = (more: NonNullable<Parameters<typeof clubData>[0]> = () => undefined) =>
    clubData((d) => {
      d.balance.club.npc.campaignChance = 1;
      d.balance.club.npc.gap = -50;
      d.balance.club.npc.endGap = -60;
      more(d);
    });

  it('the board votes when he sits in it, heads counted, his ballot included', () => {
    const ctx = setup(eager((d) => void (d.balance.club.npc.vote.base = 5)));
    const { group } = as(ctx, ROLE.boardMember);
    playRounds(ctx, 12);
    clubSystem.onMonthEnd!(ctx);
    const c = affairs(ctx).campaign!;
    expect(c.stage).toBe('vote');
    const pending = ctx.world.events.pending.at(-1)!;
    expect(pending.expiresOn).toBe(c.dueOn);
    expect(resolveDecision(ctx, pending.messageId, 'yes')).toEqual({ ok: true });
    expect(affairs(ctx).campaign).toMatchObject({ stage: 'on', groupId: group.id });
    const msg = ctx.world.inbox.find((m) => m.titleKey.includes('campaign.voteYes'))!;
    expect(Number(msg.params!.yes)).toBeGreaterThan(Number(msg.params!.no));
  });

  it('a board against it stops the leader, and he waits before trying again', () => {
    const ctx = setup(eager((d) => void (d.balance.club.npc.vote.base = -5)));
    as(ctx, ROLE.boardMember);
    playRounds(ctx, 12);
    clubSystem.onMonthEnd!(ctx);
    answerCampaignVote(ctx, 'no');
    expect(affairs(ctx).campaign).toBeNull();
    expect(told(ctx)).toEqual(['campaign.voteNo']);
    clubSystem.onMonthEnd!(ctx);
    expect(affairs(ctx).campaign).toBeNull();
  });

  it('writes the protest in the plans that have none, once, and ends when results come back', () => {
    const data = eager();
    const ctx = setup(data);
    as(ctx, 'card-holder');
    playRounds(ctx, 12);
    clubSystem.onMonthEnd!(ctx);
    expect(affairs(ctx).campaign!.stage).toBe('on');
    const [first, second] = ourMatches(ctx.world, true).filter((m) => !m.result);
    ctx.setDate(addDays(first!.date, -3));
    affairs(ctx).campaign!.lastActOn = ctx.world.date;
    days(ctx, 1);
    const plan = ctx.world.matchdayPlans[first!.id]!;
    expect(plan.protest).toBe(data.balance.club.npc.protest);
    // Somebody takes it away: the leader does not write it again.
    plan.protest = null;
    days(ctx, 1);
    expect(plan.protest).toBeNull();
    ctx.setDate(addDays(second!.date, -3));
    affairs(ctx).campaign!.lastActOn = ctx.world.date;
    days(ctx, 1);
    expect(ctx.world.matchdayPlans[second!.id]!.protest).toBe(data.balance.club.npc.protest);
    data.balance.club.npc.endGap = 50;
    clubSystem.onWeekEnd!(ctx);
    expect(affairs(ctx).campaign).toBeNull();
    expect(ctx.world.matchdayPlans[second!.id]!.protest).toBeNull();
    expect(told(ctx).at(-1)).toBe('campaign.end');
  });

  it('the protagonist outside every group: the one that leads the curva protests for real', () => {
    const ctx = setup(eager());
    const p = getProtagonist(ctx.world);
    p.career.affiliatedGroupId = null;
    playRounds(ctx, 12);
    clubSystem.onMonthEnd!(ctx);
    const c = affairs(ctx).campaign!;
    expect(c.groupId).toBe(ctx.world.fanbases[US]!.hegemonGroupId);
    const match = ourMatches(ctx.world, true).find((m) => !m.result)!;
    ctx.setDate(addDays(match.date, -1));
    c.lastActOn = ctx.world.date;
    days(ctx, 1);
    match.result = { home: 0, away: 1, aet: false, pens: null, winnerId: null };
    settleMatchday(ctx, match.id);
    expect(c.pressure).toBeGreaterThan(0);
    expect(c.lastActOn).toBe(match.date);
    // He joins another group: the campaign was not of his people.
    p.career.affiliatedGroupId = ctx.world.fanbases[US]!.groupIds.find((id) => id !== c.groupId)!;
    days(ctx, 1);
    expect(affairs(ctx).campaign).toBeNull();
  });

  it('asks the club something in its months', () => {
    const ctx = setup(clubData((d) => void (d.balance.club.npc.requestChance = 1)));
    const { group } = as(ctx, 'card-holder');
    clubSystem.onMonthEnd!(ctx); // July
    expect(affairs(ctx).request).toBeNull();
    ctx.setDate(`${ctx.world.season}-08-31`);
    clubSystem.onMonthEnd!(ctx);
    expect(affairs(ctx).request).toMatchObject({ groupId: group.id, askedBy: group.roles[ROLE.groupLeader]![0] });
  });
});
