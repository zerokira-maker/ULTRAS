/** The page of the group: who posts, topics, texts, followers, crisis (M7, block 6). */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import { POST_TONES, POST_TOPICS } from '@/data/schemas/mediaBalance';
import { ROLE } from '@/data/schemas/content';
import { evaluateCondition } from '@/sim/events/conditions';
import { applyEffect } from '@/sim/events/effects';
import { followedGroups } from '@/sim/curva/queries';
import { crisisChance, publishPost } from '@/sim/media/posts';
import { crisisOf, expectedFollowers, imageShift, reachOf } from '@/sim/media/state';
import { mediaSystem } from '@/sim/media/system';
import { getMedia } from '@/sim/media/views';
import { getRivalry, setRivalry } from '@/sim/rivals/relations';
import { emptyPlan } from '@/sim/support/planBase';
import { as, bringMatch, days, error, later, mediaData, post, printed, setup, staff, told } from './mediaHelpers';
import { US } from './clubHelpers';

const plain = mediaData();
const certain = mediaData((d) => {
  for (const t of Object.values(d.balance.media.posts.tones)) t.crisis = 1;
  for (const k of POST_TOPICS) d.balance.media.posts.risk[k] = 10;
});
const cfg = plain.balance.media;
const OK = { ok: true };
const topicOf = (ctx: ReturnType<typeof setup>, topic: string) =>
  getMedia(ctx.world, ctx.data).social.topics.find((t) => t.topic === topic)!;

describe('who can post', () => {
  it('nobody outside the group or without a role; who runs the page, speaks or leads can', () => {
    const ctx = setup(plain);
    expect(post(ctx)).toEqual(error('notMember'));
    expect(getMedia(ctx.world, plain).social.manages).toBe(false);
    as(ctx, 'card-holder');
    expect(post(ctx)).toEqual(error('role'));
    for (const role of ['social-media-manager', 'communications-head', ROLE.viceLeader, ROLE.groupLeader]) {
      const c = setup(plain);
      as(c, role);
      expect(getMedia(c.world, plain).social.manages).toBe(true);
      expect(post(c), role).toEqual(OK);
      expect(c.world.media.posts).toHaveLength(1);
    }
  });

  it('is told once that the page or the voice of the group is his', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, 'social-media-manager');
    days(ctx, 5);
    expect(told(ctx)).toEqual(['page']);
    staff(ctx, group, 'social-media-manager');
    const leader = setup(plain);
    staff(leader, as(leader, ROLE.groupLeader).group, 'social-media-manager');
    days(leader, 5);
    expect(told(leader)).toEqual(['voice']);
  });
});

describe('topics', () => {
  it('community and club are always open; matches open their own', () => {
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    ctx.world.agenda = [];
    const open = () => POST_TOPICS.filter((t) => topicOf(ctx, t).blockedKey === null);
    expect(open()).toEqual(['community', 'club']);
    expect(post(ctx, 'nextHome')).toEqual(error('topicClosed'));
    const home = bringMatch(ctx, true, cfg.posts.aheadDays);
    setRivalry(ctx.world, plain, US, home.away, 0);
    expect(open()).toEqual(['nextHome', 'community', 'club']);
    setRivalry(ctx.world, plain, US, home.away, -90);
    expect(open()).toEqual(['nextHome', 'rivals', 'community', 'club']);
    bringMatch(ctx, true, cfg.posts.aheadDays + 1);
    expect(open()).toEqual(['community', 'club']);
    const away = bringMatch(ctx, false, 1);
    setRivalry(ctx.world, plain, US, away.home, 0);
    expect(open()).toEqual(['nextAway', 'community', 'club']);
    const plan = (ctx.world.matchdayPlans[away.id] = emptyPlan(ctx.world, away.id));
    plan.travel = { status: 'banned' } as never;
    expect(open()).toEqual(['community', 'club']);
  });

  it('no invitation to a match the curva is shut out of', () => {
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    const m = bringMatch(ctx, true, 2);
    expect(topicOf(ctx, 'nextHome').options).toHaveLength(3);
    ctx.world.clubAffairs = { closure: { matchId: m.id, choice: 'home', left: 1 } } as never;
    expect(topicOf(ctx, 'nextHome')).toMatchObject({ options: [], blockedKey: 'error.media.topicClosed' });
  });

  it('the last result opens win or noWin for some days', () => {
    const ctx = setup(plain);
    const { p } = as(ctx, ROLE.groupLeader);
    const last = (outcome: 'win' | 'draw' | 'loss') =>
      (p.career.lastMatch = { date: ctx.world.date, outcome, opponentId: 'romula' } as never);
    const open = () => (['win', 'noWin'] as const).filter((t) => topicOf(ctx, t).options.length > 0);
    last('win');
    expect(open()).toEqual(['win']);
    last('draw');
    expect(open()).toEqual(['noWin']);
    last('loss');
    later(ctx, cfg.posts.resultDays);
    expect(open()).toEqual(['noWin']);
    later(ctx, 1);
    expect(open()).toEqual([]);
  });
});

describe('pauses', () => {
  it('one post every few days, the same topic after longer; the screen says when', () => {
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    const day = ctx.world.date;
    expect(post(ctx)).toEqual(OK);
    expect(post(ctx, 'club')).toEqual(error('postPause'));
    expect(topicOf(ctx, 'club')).toMatchObject({ blockedKey: 'error.media.postPause', opensOn: addDays(day, cfg.posts.pauseDays) });
    expect(topicOf(ctx, 'community')).toMatchObject({ blockedKey: 'error.media.topicPause', opensOn: addDays(day, cfg.posts.topicDays) });
    later(ctx, cfg.posts.pauseDays - 1);
    expect(post(ctx, 'club')).toEqual(error('postPause'));
    later(ctx, 1);
    expect(post(ctx)).toEqual(error('topicPause'));
    expect(post(ctx, 'club')).toEqual(OK);
    ctx.setDate(addDays(day, cfg.posts.topicDays));
    expect(post(ctx)).toEqual(OK);
  });
});

describe('texts', () => {
  it('what is shown is what is published, and never the text used last', () => {
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    const home = bringMatch(ctx, true, 5);
    setRivalry(ctx.world, plain, US, home.away, -90);
    for (const topic of ['nextHome', 'rivals', 'community', 'club'] as const)
      for (const tone of POST_TONES) {
        let last = '';
        for (let i = 0; i < 4; i++) {
          const shown = topicOf(ctx, topic).options.find((o) => o.tone === tone)!;
          expect(plain.text.known[shown.textKey], shown.textKey).toBe(1);
          expect(post(ctx, topic, tone)).toEqual(OK);
          const { textKey, params } = ctx.world.media.posts.at(-1)!;
          expect({ textKey, params }).toEqual({ textKey: shown.textKey, params: shown.params });
          expect(textKey).not.toBe(last);
          last = textKey;
          later(ctx, cfg.posts.topicDays);
          home.date = addDays(ctx.world.date, 5);
          ctx.world.agenda[0]!.date = home.date;
        }
      }
    told(ctx);
    expect(ctx.world.media.posts.length).toBe(cfg.posts.kept);
  });
});

describe('what a post does', () => {
  const run = (tone: string, topic = 'community', data = plain) => {
    const ctx = setup(data);
    const { p, group } = as(ctx, ROLE.groupLeader);
    p.attributes.communication = 20;
    p.attributes.technology = 20;
    Object.assign(group.stats, { publicImage: 50, respect: 50, reputation: 50, heat: 50 });
    const page = ctx.world.media.social[group.id]!;
    page.followers = Math.round(expectedFollowers(data, group));
    page.milestone = 1_000_000;
    const relations = ctx.world.clubs[US]!.relationWithGroups;
    relations[group.id] = 0;
    const before = { ...group.stats, followers: page.followers };
    expect(post(ctx, topic, tone)).toEqual(OK);
    return { ctx, group, before, page, relation: relations[group.id]! };
  };

  it('sober is good for the image, sharp for respect and followers, at a price', () => {
    const sober = run('sober');
    expect(sober.group.stats.publicImage).toBeCloseTo(50 + cfg.posts.tones.sober.image * 1.5, 2);
    const sharp = run('sharp');
    const fx = cfg.posts.tones.sharp;
    // Best author, reach 1: gains x 1.5, losses as they are.
    expect(sharp.group.stats.publicImage).toBeCloseTo(50 + fx.image, 2);
    expect(sharp.group.stats.heat).toBeCloseTo(50 + fx.heat, 2);
    expect(sharp.group.stats.respect).toBeCloseTo(50 + fx.respect * 1.5, 2);
    expect(sharp.page.followers - sharp.before.followers).toBeGreaterThan(sober.page.followers - sober.before.followers);
    expect(sharp.ctx.world.media.posts[0]).toMatchObject({ result: 'good', followers: sharp.page.followers - sharp.before.followers });
  });

  it('on the club it moves the relation, a sharp word on rivals is an insult', () => {
    expect(run('sober', 'club').relation).toBe(cfg.posts.club.sober);
    expect(run('sharp', 'club').relation).toBe(cfg.posts.club.sharp);
    const ctx = setup(plain);
    as(ctx, ROLE.groupLeader);
    const { away } = bringMatch(ctx, true, 3);
    setRivalry(ctx.world, plain, US, away, -50);
    expect(post(ctx, 'rivals', 'sharp')).toEqual(OK);
    expect(getRivalry(ctx.world, plain, US, away).value).toBeCloseTo(-50 + plain.balance.rivals.events.insult.value * cfg.posts.insult, 1);
  });

  it('viral: followers, reputation, news and a message', () => {
    const { ctx, group } = run('sober', 'community', mediaData((d) => void (d.balance.media.posts.viral.chance = 1)));
    expect(ctx.world.media.posts[0]!.result).toBe('viral');
    expect(group.stats.reputation).toBeCloseTo(50 + cfg.posts.viral.reputation, 2);
    expect(printed(ctx)).toEqual(['viral']);
    expect(told(ctx)).toEqual(['viral']);
  });

  it('gone wrong: no gains, a crisis', () => {
    const { ctx, group, before, page } = run('proud', 'community', certain);
    expect(ctx.world.media.posts[0]).toMatchObject({ result: 'crisis', followers: page.followers - before.followers });
    expect(group.stats.respect).toBe(50);
    expect(page.followers).toBe(Math.round(before.followers * (1 - cfg.crisis.start.followers)));
    expect(ctx.world.media.crisis).toEqual({
      groupId: group.id,
      since: ctx.world.date,
      until: addDays(ctx.world.date, cfg.crisis.days),
      postId: ctx.world.media.posts[0]!.id,
    });
    expect(printed(ctx)).toEqual(['crisis']);
    expect(told(ctx)).toEqual(['crisis']);
    expect(getMedia(ctx.world, certain).crisis).toMatchObject({ fromPost: true });
  });
});

describe('crisis', () => {
  it('wears image and followers every week, dies down by itself, and leaves a rest', () => {
    const ctx = setup(certain);
    const { p, group } = as(ctx, ROLE.groupLeader);
    group.stats.publicImage = 60;
    post(ctx);
    const image = group.stats.publicImage;
    const followers = ctx.world.media.social[group.id]!.followers;
    days(ctx, 7);
    expect(group.stats.publicImage).toBeCloseTo(image + imageShift(image, cfg.crisis.weekly.image), 5);
    expect(ctx.world.media.social[group.id]!.followers).toBeLessThan(followers);
    days(ctx, cfg.crisis.days - 8);
    expect(crisisOf(ctx.world, group.id)).not.toBeNull();
    days(ctx, 1);
    expect(ctx.world.media.crisis).toBeNull();
    expect(ctx.world.media.crisisEndedOn).toBe(ctx.world.date);
    expect(printed(ctx)).toEqual(['crisis', 'crisis-over']);
    expect(crisisChance(ctx.world, certain, group, p.id, 'club', 'sharp')).toBe(0);
    later(ctx, cfg.crisis.restDays);
    expect(crisisChance(ctx.world, certain, group, p.id, 'club', 'sharp')).toBe(1);
  });

  it('risk: sharp more than sober, a good author less; nothing while one is on', () => {
    const ctx = setup(plain);
    const real = mediaData((d) => {
      d.balance.media.posts.tones.sober.crisis = 0.01;
      d.balance.media.posts.tones.sharp.crisis = 0.08;
    });
    const { p, group } = as(ctx, ROLE.groupLeader);
    const risk = (tone: 'sober' | 'sharp', skill: number) => {
      p.attributes.communication = p.attributes.technology = skill;
      return crisisChance(ctx.world, real, group, p.id, 'community', tone);
    };
    expect(risk('sharp', 10)).toBeGreaterThan(risk('sober', 10));
    expect(risk('sharp', 20)).toBeCloseTo(0.08 * cfg.posts.risk.community * 0.5, 10);
    applyEffect(ctx, { type: 'mediaCrisis', op: 'start' }, { actors: {}, params: {} });
    expect(risk('sharp', 1)).toBe(0);
  });

  it('members without a word in it only hear of it', () => {
    const ctx = setup(plain);
    as(ctx, 'card-holder');
    applyEffect(ctx, { type: 'mediaCrisis', op: 'start' }, { actors: {}, params: {} });
    applyEffect(ctx, { type: 'mediaCrisis', op: 'start' }, { actors: {}, params: {} });
    expect(told(ctx)).toEqual(['crisisMember']);
    applyEffect(ctx, { type: 'mediaCrisis', op: 'end' }, { actors: {}, params: {} });
    expect(told(ctx)).toEqual(['crisisMember', 'crisisOver']);
  });
});

describe('followers', () => {
  it('start as many as expected and stay close to it, for every group of the curva', () => {
    const ctx = setup(plain);
    const groups = followedGroups(ctx.world);
    expect(Object.keys(ctx.world.media.social).sort()).toEqual(groups.map((g) => g.id).sort());
    for (const g of groups) {
      const page = ctx.world.media.social[g.id]!;
      expect(page.followers).toBe(Math.round(expectedFollowers(plain, g)));
      expect(reachOf(ctx.world, plain, g)).toBeCloseTo(1, 2);
      page.followers = 0;
    }
    for (let i = 0; i < 150; i++) mediaSystem.onWeekEnd!(ctx);
    for (const g of groups) {
      const ratio = ctx.world.media.social[g.id]!.followers / expectedFollowers(plain, g);
      expect(ratio).toBeGreaterThan(0.8);
      expect(ratio).toBeLessThanOrEqual(1.02);
    }
  });

  it('a silent page loses them, reach stays within its bounds', () => {
    const ctx = setup(plain);
    const { group } = as(ctx, 'social-media-manager');
    later(ctx, cfg.followers.idleDays + 1);
    for (let i = 0; i < 200; i++) mediaSystem.onWeekEnd!(ctx);
    expect(reachOf(ctx.world, plain, group)).toBeCloseTo(cfg.followers.idle, 1);
    const { min, max } = cfg.followers.reach;
    ctx.world.media.social[group.id]!.followers = 0;
    expect(reachOf(ctx.world, plain, group)).toBe(min);
    ctx.world.media.social[group.id]!.followers = 10_000_000;
    expect(reachOf(ctx.world, plain, group)).toBe(max);
  });

  it('milestones are news once; month ends make the history', () => {
    const data = mediaData((d) => void (d.balance.media.followers.milestones = [10, 1_000_000]));
    const ctx = setup(data);
    const { group } = as(ctx, ROLE.groupLeader);
    const page = ctx.world.media.social[group.id]!;
    expect(page.milestone).toBe(10);
    page.followers = 2_000_000;
    mediaSystem.onWeekEnd!(ctx);
    page.followers = 100;
    mediaSystem.onWeekEnd!(ctx);
    page.followers = 2_000_000;
    mediaSystem.onWeekEnd!(ctx);
    expect(printed(ctx)).toEqual(['milestone']);
    expect(getMedia(ctx.world, data).social.trend).toBeNull();
    for (let i = 0; i < cfg.followers.history + 3; i++) mediaSystem.onMonthEnd!(ctx);
    expect(page.history).toHaveLength(cfg.followers.history);
    page.followers += 7;
    expect(getMedia(ctx.world, data).social.trend).toBe(7);
  });
});

describe('the page without the protagonist', () => {
  const busy = mediaData((d) => void (d.balance.media.npc.gapDays = 10));

  it('its manager posts; not when the protagonist is the first in charge', () => {
    const ctx = setup(busy);
    const { group } = as(ctx, 'card-holder');
    const author = staff(ctx, group, 'social-media-manager');
    days(ctx, 90);
    const { posts } = ctx.world.media;
    expect(posts.length).toBeGreaterThan(4);
    expect(posts.every((p) => p.authorId === author && p.groupId === group.id)).toBe(true);
    for (let i = 1; i < posts.length; i++) expect(posts[i]!.date >= addDays(posts[i - 1]!.date, 10)).toBe(true);
    told(ctx);

    const mine = setup(busy);
    as(mine, 'social-media-manager');
    days(mine, 90);
    expect(mine.world.media.posts).toEqual([]);
  });

  it('he leads and somebody else runs it: the page fills his silences', () => {
    const ctx = setup(busy);
    const { p, group } = as(ctx, ROLE.groupLeader);
    const author = staff(ctx, group, 'social-media-manager');
    post(ctx);
    days(ctx, 9);
    expect(ctx.world.media.posts.map((x) => x.authorId)).toEqual([p.id]);
    days(ctx, 20);
    expect(ctx.world.media.posts.slice(1).every((x) => x.authorId === author)).toBe(true);
    expect(ctx.world.media.posts.length).toBeGreaterThan(1);
  });
});

describe('groups that change', () => {
  it('a dead group closes its page and its crisis; a new one opens one', () => {
    const ctx = setup(plain);
    const { p, group } = as(ctx, ROLE.groupLeader);
    post(ctx);
    applyEffect(ctx, { type: 'mediaCrisis', op: 'start' }, { actors: {}, params: {} });
    group.dissolvedOn = ctx.world.date;
    expect(getMedia(ctx.world, plain).group?.id).not.toBe(group.id);
    days(ctx, 8);
    expect(ctx.world.media.crisis).toBeNull();
    expect(ctx.world.media.social[group.id]).toBeUndefined();
    const other = followedGroups(ctx.world)[0]!;
    p.groupId = other.id;
    delete ctx.world.media.social[other.id];
    expect(getMedia(ctx.world, plain).social).toMatchObject({ posts: [], followers: Math.round(expectedFollowers(plain, other)) });
    days(ctx, 1);
    expect(ctx.world.media.social[other.id]).toBeDefined();
  });

  it('a curva without groups: nothing to show, nothing breaks', () => {
    const ctx = setup(plain);
    for (const g of followedGroups(ctx.world)) g.dissolvedOn = ctx.world.date;
    days(ctx, 15);
    mediaSystem.onMonthEnd!(ctx);
    expect(ctx.world.media.social).toEqual({});
    const view = getMedia(ctx.world, plain);
    expect(view.group).toBeNull();
    expect(view.social.topics.every((t) => t.options.length === 0 && t.blockedKey)).toBe(true);
    expect(post(ctx)).toEqual(error('notMember'));
  });

  it('who has left a group no longer sees nor pays for its page', () => {
    const ctx = setup(plain);
    const { p, group } = as(ctx, ROLE.groupLeader);
    post(ctx);
    applyEffect(ctx, { type: 'mediaCrisis', op: 'start' }, { actors: {}, params: {} });
    const other = followedGroups(ctx.world).find((g) => g.id !== group.id)!;
    p.groupId = other.id;
    const view = getMedia(ctx.world, plain);
    expect(view).toMatchObject({ group: { id: other.id }, crisis: null });
    expect(view.social.posts).toEqual([]);
    const before = printed(ctx);
    days(ctx, cfg.crisis.days + 1);
    expect(ctx.world.media.crisis).toBeNull();
    expect(printed(ctx)).toEqual(before);
  });
});

describe('events', () => {
  const scope = { actors: {}, params: {} };

  it('conditions on the page and effects on image, followers and crisis', () => {
    const ctx = setup(plain);
    const holds = (c: object) => evaluateCondition(ctx, { type: 'media', ...c }, scope);
    const { p, group } = as(ctx, 'social-media-manager');
    group.stats.publicImage = 40;
    expect(holds({ manages: true, speaks: false, crisis: false, minImage: 40, maxImage: 40 })).toBe(true);
    expect(holds({ minImage: 41 })).toBe(false);
    expect(holds({ minReach: 0.9, maxReach: 1.1 })).toBe(true);
    expect(holds({ minReach: 1.2 })).toBe(false);
    applyEffect(ctx, { type: 'groupImage', delta: 5 }, scope);
    expect(group.stats.publicImage).toBeCloseTo(40 + imageShift(40, 5), 8);
    const { followers } = ctx.world.media.social[group.id]!;
    applyEffect(ctx, { type: 'followers', share: -0.1 }, scope);
    expect(ctx.world.media.social[group.id]!.followers).toBe(Math.round(followers * 0.9));
    applyEffect(ctx, { type: 'mediaCrisis', op: 'start' }, scope);
    expect(holds({ crisis: true })).toBe(true);
    applyEffect(ctx, { type: 'mediaCrisis', op: 'end' }, scope);
    expect(holds({ crisis: true })).toBe(false);
    p.groupId = null;
    p.career.affiliatedGroupId = null;
    expect(holds({ crisis: false })).toBe(false);
    for (const e of [{ type: 'groupImage', delta: 5 }, { type: 'followers', share: 0.1 }, { type: 'mediaCrisis', op: 'start' }] as const)
      applyEffect(ctx, e, scope);
    expect(ctx.world.media.crisis).toBeNull();
  });
});

describe('determinism', () => {
  it('same day, same choice, same result; the engine RNG is not touched by a post that is not news', () => {
    const run = () => {
      const ctx = setup(mediaData((d) => void (d.balance.media.posts.tones.sharp.crisis = 0.5)));
      const { p, group } = as(ctx, ROLE.groupLeader);
      const rng = ctx.rng.getState();
      ctx.world.media.social[group.id]!.milestone = 1_000_000;
      publishPost(ctx, group, p.id, 'community', 'sober');
      expect(ctx.rng.getState()).toEqual(rng);
      for (let i = 0; i < 6; i++) {
        later(ctx, 15);
        post(ctx, 'community', 'sharp');
      }
      return JSON.stringify([ctx.world.media, ctx.world.news]);
    };
    expect(run()).toBe(run());
  });
});
