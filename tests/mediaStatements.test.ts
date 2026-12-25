/** Official statements: occasions, pauses, effects, the group without the protagonist (M7, block 6). */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { STATEMENT_STANCES, STATEMENT_SUBJECTS, type StatementSubject } from '@/data/schemas/mediaBalance';
import { ROLE } from '@/data/schemas/content';
import { applyEffect } from '@/sim/events/effects';
import { expectedFollowers, reachOf } from '@/sim/media/state';
import { getMedia } from '@/sim/media/views';
import { pushNews } from '@/sim/media/news';
import { emptyPlan } from '@/sim/support/planBase';
import { US } from './clubHelpers';
import type { TestContext } from './helpers';
import { as, bringMatch, days, error, fight, fined, later, mediaData, printed, setup, staff, state, told } from './mediaHelpers';

const plain = mediaData();
const cfg = plain.balance.media;
const st = cfg.statements;
const OK = { ok: true };
const scope = { actors: {}, params: {} };

const subjectOf = (ctx: TestContext, subject: StatementSubject) =>
  getMedia(ctx.world, ctx.data).statements.subjects.find((s) => s.subject === subject)!;
const crisis = (ctx: TestContext) => applyEffect(ctx, { type: 'mediaCrisis', op: 'start' }, scope);

function banTrip(ctx: TestContext, how: 'banned' | 'residentsBan', decided = true) {
  const m = bringMatch(ctx, false, 2);
  const plan = (ctx.world.matchdayPlans[m.id] = emptyPlan(ctx.world, m.id));
  plan.travel = { status: how === 'banned' ? 'banned' : 'planned', prescriptions: { banned: false, residentsBan: false, decided, [how]: true } } as never;
  return m;
}

describe('who speaks', () => {
  it('head of communication, vice leader and leader; not who only runs the page', () => {
    expect(state(setup(plain))).toEqual(error('notMember'));
    for (const role of ['card-holder', 'social-media-manager']) {
      const ctx = setup(plain);
      as(ctx, role);
      expect(state(ctx), role).toEqual(error('role'));
    }
    for (const role of ['communications-head', ROLE.viceLeader, ROLE.groupLeader]) {
      const ctx = setup(plain);
      const { p, group } = as(ctx, role);
      expect(getMedia(ctx.world, plain).statements.speaks).toBe(true);
      expect(state(ctx), role).toEqual(OK);
      expect(ctx.world.media.statements).toMatchObject([{ authorId: p.id, groupId: group.id, subject: 'club', refId: null }]);
      expect(printed(ctx)).toEqual(['statement-firm']);
      expect(told(ctx)).toEqual([]);
    }
  });
});

describe('occasions', () => {
  it('without one there is nothing to answer', () => {
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    ctx.world.matchdayPlans = {};
    for (const s of ['clash', 'sanction', 'restrictions']) expect(state(ctx, s)).toEqual(error('noOccasion'));
    expect(state(ctx, 'crisis')).toEqual(error('noCrisis'));
    expect(subjectOf(ctx, 'clash')).toMatchObject({ options: [], about: null, opensOn: null });
  });

  it('a clash of ours, a sanction, a closed trip, a crisis: each once', () => {
    const open: Record<Exclude<StatementSubject, 'club'>, (ctx: TestContext, group: Parameters<typeof fight>[1]) => void> = {
      clash: (ctx, group) => void fight(ctx, group),
      sanction: (ctx) => fined(ctx),
      restrictions: (ctx) => void banTrip(ctx, 'residentsBan'),
      crisis,
    };
    for (const [subject, happen] of Object.entries(open)) {
      const ctx = setup(mediaData((d) => {
        d.balance.media.crisis.end = { open: 0, firm: 0, hard: 0 };
        d.balance.media.crisis.endSkill = 0;
        d.balance.media.statements.pauseDays = 0;
      }));
      const { group } = as(ctx, ROLE.groupLeader);
      happen(ctx, group);
      expect(subjectOf(ctx, subject as StatementSubject).options).toHaveLength(3);
      expect(state(ctx, subject), subject).toEqual(OK);
      expect(state(ctx, subject), subject).toEqual(error('answered'));
      told(ctx);
    }
  });

  it('only for some days, only our fights, and a new one can be answered', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, ROLE.groupLeader);
    fight(ctx, group);
    later(ctx, st.occasionDays);
    expect(subjectOf(ctx, 'clash').blockedKey).toBeNull();
    later(ctx, 1);
    expect(state(ctx, 'clash')).toEqual(error('noOccasion'));
    fight(ctx, { id: 'someone-else' } as never, 'clash-2');
    expect(state(ctx, 'clash')).toEqual(error('noOccasion'));
    fight(ctx, group, 'clash-3');
    ctx.world.clashes.history.at(-1)!.resolution = 'avoided';
    expect(state(ctx, 'clash')).toEqual(error('noOccasion'));
    fight(ctx, group, 'clash-4');
    expect(state(ctx, 'clash')).toEqual(OK);
    later(ctx, st.pauseDays);
    fight(ctx, group, 'clash-5');
    expect(state(ctx, 'clash')).toEqual(OK);
  });

  it('a trip not decided yet, or already played, is not one', () => {
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    ctx.world.matchdayPlans = {};
    banTrip(ctx, 'banned', false);
    expect(state(ctx, 'restrictions')).toEqual(error('noOccasion'));
    const m = banTrip(ctx, 'banned');
    expect(subjectOf(ctx, 'restrictions').blockedKey).toBeNull();
    ctx.setDate(addDays(m.date, 1));
    expect(state(ctx, 'restrictions')).toEqual(error('noOccasion'));
  });

  it('the screen shows the news it answers', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, ROLE.groupLeader);
    pushNews(ctx, { key: 'news.clash.win' });
    later(ctx, 1);
    fight(ctx, group);
    expect(subjectOf(ctx, 'clash').about).toBeNull();
    const item = pushNews(ctx, { key: 'news.clash.defeat' });
    expect(subjectOf(ctx, 'clash').about).toMatchObject({ titleKey: item.titleKey, date: item.date });
    crisis(ctx);
    expect(subjectOf(ctx, 'crisis').about!.titleKey).toContain('media.crisis.');
  });
});

describe('pauses', () => {
  it('between any two, longer between two on the club', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, ROLE.groupLeader);
    const day = ctx.world.date;
    expect(state(ctx)).toEqual(OK);
    fight(ctx, group);
    expect(state(ctx, 'clash')).toEqual(error('statementPause'));
    expect(subjectOf(ctx, 'clash').opensOn).toBe(addDays(day, st.pauseDays));
    expect(state(ctx)).toEqual(error('clubPause'));
    expect(subjectOf(ctx, 'club').opensOn).toBe(addDays(day, st.clubDays));
    later(ctx, st.pauseDays);
    expect(state(ctx, 'clash')).toEqual(OK);
    ctx.setDate(addDays(day, st.clubDays - 1));
    expect(state(ctx)).toEqual(error('clubPause'));
    later(ctx, 1);
    expect(state(ctx)).toEqual(OK);
  });
});

describe('what a statement does', () => {
  const quiet = mediaData((d) => {
    d.balance.media.tone.effect = { local: 0, national: 0 };
    d.balance.media.statements.clubDays = 0;
    d.balance.media.statements.pauseDays = 0;
  });

  it('effects by stance, subject and reach; the shown signs agree', () => {
    for (const stance of STATEMENT_STANCES) {
      const ctx = setup(quiet);
      const { group } = as(ctx, ROLE.groupLeader);
      Object.assign(group.stats, { publicImage: 50, respect: 50, reputation: 50, heat: 50 });
      ctx.world.media.social[group.id]!.followers = Math.round(expectedFollowers(quiet, group) * 1.2);
      const weight = reachOf(ctx.world, quiet, group);
      const relations = ctx.world.clubs[US]!.relationWithGroups;
      relations[group.id] = 0;
      const { effects } = subjectOf(ctx, 'club').options.find((o) => o.stance === stance)!;
      state(ctx, 'club', stance);
      const fx = st.stances[stance];
      expect(group.stats.publicImage).toBeCloseTo(50 + fx.image * weight, 6);
      expect(group.stats.respect).toBeCloseTo(50 + fx.respect * weight, 6);
      expect(group.stats.reputation).toBeCloseTo(50 + fx.reputation * weight, 6);
      expect(group.stats.heat).toBeCloseTo(50 + fx.heat * weight, 6);
      expect(relations[group.id]).toBeCloseTo(fx.club * weight, 6);
      expect(effects).toEqual({
        image: Math.sign(group.stats.publicImage - 50),
        respect: Math.sign(group.stats.respect - 50),
        heat: Math.sign(group.stats.heat - 50),
        club: Math.sign(relations[group.id]!),
      });
    }
  });

  it('one after another they are worth less, until they are forgotten', () => {
    const ctx = setup(quiet);
    const { group } = as(ctx, ROLE.groupLeader);
    const gain = () => {
      Object.assign(group.stats, { publicImage: 50, reputation: 50 });
      state(ctx, 'club', 'open');
      return group.stats.publicImage - 50;
    };
    const first = gain();
    expect(gain()).toBeCloseTo(first / (1 + st.inflation), 6);
    expect(gain()).toBeCloseTo(first / (1 + 2 * st.inflation), 6);
    expect(getMedia(ctx.world, quiet).statements.worth).not.toBe('high');
    later(ctx, st.inflationDays);
    expect(getMedia(ctx.world, quiet).statements.worth).toBe('high');
    expect(gain()).toBeCloseTo(first, 6);
  });

  it('on a crisis it may end it', () => {
    for (const end of [1, 0]) {
      const ctx = setup(mediaData((d) => {
        d.balance.media.crisis.end = { open: end, firm: end, hard: end };
        d.balance.media.crisis.endSkill = 0;
      }));
      as(ctx, ROLE.groupLeader);
      crisis(ctx);
      later(ctx, 1);
      expect(state(ctx, 'crisis', 'open')).toEqual(OK);
      expect(ctx.world.media.crisis === null).toBe(end === 1);
      expect(printed(ctx)).toEqual(['crisis', 'statement-open', ...(end ? ['crisis-over'] : [])]);
    }
  });
});

describe('the group without the protagonist', () => {
  const talkative = mediaData((d) => {
    for (const s of STATEMENT_SUBJECTS) if (s !== 'club') d.balance.media.npc.chance[s] = 1;
  });

  it('who speaks for it answers after some days, and the members read it', () => {
    const ctx = setup(talkative);
    const { group } = as(ctx, 'card-holder');
    const author = staff(ctx, group, 'communications-head');
    const day = ctx.world.date;
    fight(ctx, group);
    days(ctx, 6);
    const { min, max } = cfg.npc.delay;
    const [statement, ...rest] = ctx.world.media.statements;
    expect(rest).toEqual([]);
    expect(statement).toMatchObject({ authorId: author, subject: 'clash', refId: 'clash-1' });
    expect(statement!.date >= addDays(day, min) && statement!.date <= addDays(day, max)).toBe(true);
    expect(told(ctx)).toEqual(['statement']);
  });

  it('two things at once: the second waits for the pause', () => {
    const ctx = setup(talkative);
    const { group } = as(ctx, 'card-holder');
    fight(ctx, group);
    fined(ctx);
    days(ctx, 10);
    const [a, b, ...rest] = ctx.world.media.statements;
    expect(rest).toEqual([]);
    expect([a!.subject, b!.subject].sort()).toEqual(['clash', 'sanction']);
    expect(b!.date >= addDays(a!.date, st.pauseDays)).toBe(true);
  });

  it('nobody speaks over the protagonist when it is his job', () => {
    const ctx = setup(talkative);
    const { group } = as(ctx, ROLE.viceLeader);
    fight(ctx, group);
    fined(ctx);
    days(ctx, 12);
    expect(ctx.world.media.statements).toEqual([]);
  });

  it('the temper of the leader sets the stance', () => {
    const hard = (temperament: number) => {
      let n = 0;
      for (let i = 0; i < 30; i++) {
        const ctx = setup(talkative, 7);
        const { group } = as(ctx, 'card-holder');
        ctx.world.members[group.roles['group-leader']![0]!]!.attributes.temperament = temperament;
        fight(ctx, group, `clash-${i}`);
        days(ctx, 4);
        if (ctx.world.media.statements[0]!.stance === 'hard') n += 1;
      }
      return n;
    };
    expect(hard(20)).toBeGreaterThan(hard(1));
  }, 60_000);
});
