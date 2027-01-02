/** Members with a DASPO (sim/law/banned.ts, bannedMoves.ts, bannedViews.ts): what is done for them, and what comes of doing nothing. */
import { describe, expect, it } from 'vitest';
import { ROLE } from '@/data/schemas/content';
import { BANNED_GESTURES } from '@/data/schemas/bannedBalance';
import { conditionSchema, effectSchema, eventDefSchema, type Condition, type EventDef } from '@/data/schemas/events';
import type { GameData } from '@/data/loader';
import { paramsOfKeys } from '@/data/textCatalog';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { evaluateCondition } from '@/sim/events/conditions';
import { missingParams } from '@/sim/events/context';
import { applyEffect } from '@/sim/events/effects';
import { prepareEvent } from '@/sim/events/engine';
import { activeGroups, groupLeaderId } from '@/sim/group/queries';
import { removeMemberFromGroup } from '@/sim/group/membership';
import type { Group } from '@/sim/group/types';
import { bannedParams, lastGesture, treatmentOf } from '@/sim/law/banned';
import { bannedMonth, makeGesture, showBanners } from '@/sim/law/bannedMoves';
import { getBannedView } from '@/sim/law/bannedViews';
import { informerWeight } from '@/sim/law/informer';
import { assignDaspo } from '@/sim/law/justice';
import { getJusticeView } from '@/sim/law/views';
import { getRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { openTabs, sharedNotes } from '@/ui/screens/justice/logic';
import { as, ourMatches, relation, send } from './clubHelpers';
import { realData, type TestContext } from './helpers';
import { justiceData, later, plainMembers, setup } from './justiceHelpers';

const { text } = realData();
const error = (key: string) => ({ ok: false, errorKey: `error.banned.${key}` });
const ok = { ok: true };
const noScope = { actors: {}, params: {} };

/** No event and no NPC gesture unless a test wants them. */
const quiet = (mutate: (d: GameData) => void = () => undefined): GameData =>
  justiceData({}, (d) => {
    d.events = [];
    d.tasks = [];
    Object.assign(d.balance.banned.npc, { base: 0, care: 0 });
    mutate(d);
  });
const plain = quiet();
const cfg = plain.balance.banned;

/** `n` members out from today, in a group of the protagonist with money and a neutral mood. */
function scene(role: string = ROLE.groupLeader, n = 1, data = plain) {
  const ctx = setup(data);
  const { p, group } = as(ctx, role);
  group.treasury = 2000;
  Object.assign(group.stats, { cohesion: 50, heat: 10 });
  const out = plainMembers(ctx, group).slice(0, n);
  for (const m of out) ban(ctx, m);
  return { ctx, p, group, out, first: out[0]! };
}

function ban(ctx: TestContext, m: Member): void {
  Object.assign(m.status, { morale: 50, attachment: 50 });
  assignDaspo(ctx, m.id, { gravity: 0.5, months: 24, reporting: false }, () => 0.5);
}

const help = (ctx: TestContext, gesture: string, memberId?: string) => send(ctx, 'helpBanned', { gesture, ...(memberId && { memberId }) });
const deeds = (group: Group) => (group.honour?.reasons ?? []).filter((r) => r.kind.startsWith('banned')).map((r) => r.kind);

function told(ctx: TestContext): string[] {
  const messages = ctx.world.inbox.filter((m) => m.titleKey.startsWith('bannedMsg.'));
  for (const m of messages) {
    expect(text.known[m.bodyKey], m.bodyKey).toBe(1);
    expect(missingParams(paramsOfKeys(text, [m.titleKey, m.bodyKey]), m.params ?? {}), m.bodyKey).toEqual([]);
  }
  return messages.map((m) => m.titleKey.split('.')[1]!);
}

/** The next match of ours at home, on paper, already played. */
function homeMatch(ctx: TestContext): void {
  const match = ourMatches(ctx.world, true).find((m) => m.date > ctx.world.date && !m.neutral)!;
  ctx.setDate(match.date);
  match.result = { home: 1, away: 0, aet: false, pens: null, winnerId: null };
  showBanners(ctx);
}

describe('the gestures', () => {
  it('a visit: money, morale, attachment, relation, and he is supported', () => {
    const { ctx, p, group, first } = scene();
    const before = { relation: getRelation(ctx.world, p.id, first.id), cohesion: group.stats.cohesion, honour: group.honour?.value ?? 50 };
    expect(treatmentOf(ctx.world, plain, group, first)).toBe('waiting');
    expect(help(ctx, 'visit', first.id)).toEqual(ok);
    expect(group.treasury).toBe(2000 - cfg.gestures.visit.cost);
    expect(first.status.morale).toBe(50 + cfg.gestures.visit.morale);
    expect(first.status.attachment).toBe(50 + cfg.gestures.visit.attachment);
    expect(getRelation(ctx.world, p.id, first.id)).toBeGreaterThan(before.relation);
    expect(group.stats.cohesion).toBeGreaterThan(before.cohesion);
    expect(group.honour!.value).toBeGreaterThan(before.honour);
    expect(treatmentOf(ctx.world, plain, group, first)).toBe('supported');
  });

  it('the costs stay within what was agreed: 200 for one, 60 for a visit', () => {
    expect(cfg.gestures.collection.cost).toBeLessThanOrEqual(200);
    expect(cfg.gestures.visit.cost).toBeLessThanOrEqual(60);
    expect([cfg.gestures.banner.cost, cfg.gestures.job.cost]).toEqual([0, 0]);
  });

  it('a collection for all is shared, with a limit, and reaches everybody', () => {
    const { ctx, group, out } = scene(ROLE.groupLeader, 8);
    expect(help(ctx, 'collection')).toEqual(ok);
    expect(group.treasury).toBe(2000 - cfg.collectionForAll.max);
    for (const m of out) expect(lastGesture(group, m)).toEqual({ kind: 'collection', on: ctx.world.date });
  });

  it('the same gesture for the same person needs time, for somebody else it does not', () => {
    const { ctx, out } = scene(ROLE.groupLeader, 2);
    for (const kind of ['collection', 'visit', 'job'] as const) {
      expect(help(ctx, kind, out[0]!.id), kind).toEqual(ok);
      expect(help(ctx, kind, out[0]!.id), kind).toEqual(error('resting'));
      expect(help(ctx, kind, out[1]!.id), kind).toEqual(ok);
    }
    later(ctx, cfg.gestures.visit.restDays);
    expect(help(ctx, 'visit', out[0]!.id)).toEqual(ok);
    expect(help(ctx, 'job', out[0]!.id)).toEqual(error('resting'));
  });

  it('with an empty cash box somebody goes to see him all the same, and nothing goes below zero', () => {
    const { ctx, group, first } = scene();
    group.treasury = 10;
    expect(help(ctx, 'collection', first.id)).toEqual(error('noMoney'));
    expect(help(ctx, 'visit', first.id)).toEqual(ok);
    expect(group.treasury).toBe(0);
    // An event has already decided: what there is.
    makeGesture(ctx, group, 'collection', first.id);
    expect(group.treasury).toBe(0);
    expect(first.status.morale).toBe(50 + cfg.gestures.visit.morale + cfg.gestures.collection.morale * cfg.collectionLeast);
  });

  it('the banner comes out at the next home match, not before, and the club and the questura notice', () => {
    const { ctx, group, out } = scene(ROLE.groupLeader, 2);
    const before = relation(ctx, group);
    expect(help(ctx, 'banner')).toEqual(ok);
    expect(help(ctx, 'banner')).toEqual(error('planned'));
    showBanners(ctx);
    expect([lastGesture(group, out[0]!), group.stats.heat]).toEqual([null, 10]);
    homeMatch(ctx);
    for (const m of out) expect(lastGesture(group, m)?.kind).toBe('banner');
    expect(group.stats.heat).toBe(10 + cfg.gestures.banner.heat);
    expect(relation(ctx, group)).toBe(before + cfg.gestures.banner.club);
    expect(told(ctx)).toEqual(['banner']);
    expect(help(ctx, 'banner')).toEqual(error('resting'));
  });

  it('the club is counted once: an event that brings out the banner says it by itself', () => {
    const { ctx, group } = scene();
    const before = relation(ctx, group);
    applyEffect(ctx, effectSchema.parse({ type: 'bannedGesture', kind: 'banner' }), noScope);
    homeMatch(ctx);
    expect(relation(ctx, group)).toBe(before);
    expect(group.banned!.all.banner).toBe(ctx.world.date);
  });

  it('is no factory of honour: each gesture is worth less than the one before', () => {
    const { ctx, group, out } = scene(ROLE.groupLeader, 6);
    for (const m of out) for (const kind of ['collection', 'visit', 'job']) help(ctx, kind, m.id);
    expect((group.honour?.value ?? 50) - 50).toBeLessThanOrEqual(2 * plain.balance.honour.deeds.bannedHelped);
    expect(group.stats.cohesion).toBeLessThan(52);
  });

  it('loyalty grows slowly, and not beyond its cap', () => {
    const { ctx, group, first } = scene();
    first.attributes.loyalty = 10;
    for (let i = 0; i < 4; i++) makeGesture(ctx, group, 'visit', first.id);
    expect(first.attributes.loyalty).toBeLessThanOrEqual(11);
    first.attributes.loyalty = cfg.caps.loyalty;
    for (let i = 0; i < 60; i++) makeGesture(ctx, group, 'visit', first.id);
    expect(first.attributes.loyalty).toBe(cfg.caps.loyalty);
    expect(first.status.attachment).toBeLessThanOrEqual(cfg.caps.attachment);
  });

  it('refuses what makes no sense: a visit to everybody, a banner for one, somebody who can come in', () => {
    const { ctx, group, out, first } = scene(ROLE.groupLeader, 1);
    const free = plainMembers(ctx, group).find((m) => !out.includes(m))!;
    expect(help(ctx, 'visit').ok).toBe(false);
    expect(help(ctx, 'banner', first.id).ok).toBe(false);
    expect(help(ctx, 'visit', free.id)).toEqual(error('nobody'));
  });
});

describe('who decides', () => {
  it('the head of legal affairs and the vice leader do, with the money of the group', () => {
    for (const role of ['legal-head', ROLE.viceLeader]) {
      const { ctx, group, first } = scene(role);
      expect(getBannedView(ctx.world, plain)!.mode, role).toBe('direct');
      expect(help(ctx, 'collection', first.id), role).toEqual(ok);
      expect(group.treasury, role).toBe(2000 - cfg.gestures.collection.cost);
    }
  });

  it('the treasurer and the hq manager propose: a yes does it, a no waits', () => {
    for (const yes of [true, false]) {
      const data = quiet((d) => Object.assign(d.balance.powers.ask, yes ? { min: 1, max: 1 } : { min: 0, max: 0 }));
      const { ctx, group, first } = scene('treasurer', 1, data);
      expect(getBannedView(ctx.world, data)!.mode).toBe('ask');
      expect(help(ctx, 'collection', first.id)).toEqual(ok);
      expect(group.treasury).toBe(yes ? 2000 - cfg.gestures.collection.cost : 2000);
      expect(told(ctx)).toEqual(yes ? [] : ['refused']);
      expect(help(ctx, 'job', first.id)).toEqual(yes ? ok : error('refused'));
      // To go by himself he asks nobody.
      expect(help(ctx, 'visit', first.id)).toEqual(ok);
    }
  });

  it('anybody else can go and see one of them, out of his own pocket', () => {
    const { ctx, p, group, out } = scene('card-holder', 2);
    p.personalMoney = 100;
    expect(help(ctx, 'collection', out[0]!.id)).toEqual(error('role'));
    expect(help(ctx, 'banner')).toEqual(error('role'));
    expect(help(ctx, 'visit', out[0]!.id)).toEqual(ok);
    expect([p.personalMoney, group.treasury, deeds(group)]).toEqual([100 - cfg.own.cost, 2000, []]);
    expect(out[0]!.status.morale).toBe(50 + cfg.gestures.visit.morale * cfg.own.share);
    expect(treatmentOf(ctx.world, plain, group, out[0]!)).toBe('supported');
    expect(help(ctx, 'visit', out[1]!.id)).toEqual(error('ownResting'));
    later(ctx, cfg.own.restDays);
    p.personalMoney = 0;
    expect(help(ctx, 'visit', out[1]!.id)).toEqual(error('noOwnMoney'));
  });
});

describe('left alone', () => {
  it('only after the days have passed: then morale, attachment, the leader and honour pay, once', () => {
    const { ctx, p, group, first } = scene();
    later(ctx, cfg.forgottenDays - 1);
    bannedMonth(ctx);
    expect([first.status.morale, first.status.attachment, deeds(group)]).toEqual([50, 50, []]);
    later(ctx, 1);
    const before = getRelation(ctx.world, p.id, first.id);
    bannedMonth(ctx);
    expect(treatmentOf(ctx.world, plain, group, first)).toBe('forgotten');
    expect([first.status.morale, first.status.attachment]).toEqual([50 + cfg.forgotten.morale, 50 + cfg.forgotten.attachment]);
    expect(getRelation(ctx.world, p.id, first.id)).toBeLessThan(before);
    later(ctx, 30);
    bannedMonth(ctx);
    expect(deeds(group)).toEqual(['bannedForgotten']);
    expect(told(ctx)).toEqual(['forgotten']);
    later(ctx, cfg.forgotten.honourEvery);
    bannedMonth(ctx);
    expect(deeds(group)).toHaveLength(2);
  });

  it('something for everybody counts for each of them, and a gesture starts the count again', () => {
    const { ctx, group, out } = scene(ROLE.groupLeader, 2);
    later(ctx, 80);
    help(ctx, 'collection');
    later(ctx, 80);
    for (const m of out) expect(treatmentOf(ctx.world, plain, group, m)).toBe('waiting');
    later(ctx, 10);
    for (const m of out) expect(treatmentOf(ctx.world, plain, group, m)).toBe('forgotten');
  });

  it('who is forgotten is more likely to talk to the questura', () => {
    const { ctx, first } = scene();
    first.hidden.informantRisk = 18;
    later(ctx, cfg.forgottenDays - 1);
    const before = informerWeight(ctx.world, plain, first);
    later(ctx, 1);
    expect(informerWeight(ctx.world, plain, first) / before).toBeCloseTo(cfg.forgotten.informer);
  });

  it('gestures of an older DASPO do not count', () => {
    const { ctx, group, first } = scene();
    help(ctx, 'job', first.id);
    first.status.daspo = null;
    later(ctx, 10);
    ban(ctx, first);
    expect(lastGesture(group, first)).toBeNull();
  });
});

describe('the protagonist has one', () => {
  const generous = quiet((d) => Object.assign(d.balance.banned.npc, { base: 1, care: 0, cashTimes: 1, weights: { banner: 0, collection: 0, visit: 1, job: 0 } }));

  it('sees how he is treated; forgotten after months', () => {
    const { ctx, p } = scene('card-holder', 0);
    expect(getJusticeView(ctx.world, plain).protagonist.treatment).toBeNull();
    ban(ctx, p);
    expect(getJusticeView(ctx.world, plain).protagonist.treatment).toEqual({ treatment: 'waiting', last: null });
    later(ctx, cfg.forgottenDays);
    expect(getJusticeView(ctx.world, plain).protagonist.treatment!.treatment).toBe('forgotten');
    expect(getJusticeView(ctx.world, plain).banned!.people).toEqual([]);
  });

  it('the leader comes to see him, and a message says so', () => {
    const { ctx, p, group } = scene('card-holder', 0, generous);
    ban(ctx, p);
    later(ctx, 30);
    bannedMonth(ctx);
    expect(lastGesture(group, p)).toEqual({ kind: 'visit', on: ctx.world.date });
    expect(told(ctx)).toEqual(['ownVisit']);
    expect(ctx.world.inbox.at(-1)!.params!['boss']).toBeTruthy();
  });

  it('his share of a collection ends up in his pocket', () => {
    const { ctx, p, group } = scene('card-holder', 0);
    ban(ctx, p);
    const before = p.personalMoney;
    makeGesture(ctx, group, 'collection', p.id);
    expect(p.personalMoney).toBe(before + cfg.gestures.collection.cost);
  });
});

describe('the leaders who are not him', () => {
  const sure = quiet((d) => Object.assign(d.balance.banned.npc, { base: 1, care: 0 }));

  it('do one gesture a month at most, for who has waited longest, without a message', () => {
    const { ctx, group } = scene('card-holder', 2, sure);
    later(ctx, 30);
    bannedMonth(ctx);
    const { banner, people } = group.banned!;
    expect(Object.values(people).flatMap((d) => Object.values(d)).length + (banner ? 1 : 0)).toBe(1);
    expect(told(ctx)).toEqual([]);
  });

  it('a leader with little loyalty and nobody to rely on does less', () => {
    const data = quiet((d) => Object.assign(d.balance.banned.npc, { base: 0.5, care: 0.5 }));
    const done = (worth: number): number => {
      const { ctx, group } = scene('card-holder', 3, data);
      const leader = ctx.world.members[groupLeaderId(group)!]!;
      leader.attributes.loyalty = worth;
      leader.hidden.reliability = worth;
      for (let i = 0; i < 6; i++) {
        later(ctx, 30);
        bannedMonth(ctx);
      }
      return group.banned!.recent.length;
    };
    expect(done(20)).toBeGreaterThan(done(1));
  });

  it('nobody does it for the protagonist who decides', () => {
    for (const role of [ROLE.groupLeader, 'legal-head']) {
      const { ctx, group } = scene(role, 2, sure);
      later(ctx, 30);
      bannedMonth(ctx);
      expect([group.banned!.people, group.banned!.recent], role).toEqual([{}, []]);
    }
  });

  it('spend nothing when there is little in the cash box', () => {
    const data = quiet((d) => Object.assign(d.balance.banned.npc, { base: 1, care: 0, weights: { banner: 0, collection: 1, visit: 1, job: 0 } }));
    const { ctx, group } = scene('card-holder', 2, data);
    group.treasury = cfg.gestures.visit.cost;
    later(ctx, 30);
    bannedMonth(ctx);
    expect(group.treasury).toBe(cfg.gestures.visit.cost);
  });
});

describe('nobody is banned, older saves, the same luck', () => {
  it('a group without anybody banned is not touched', () => {
    const { ctx } = scene(ROLE.groupLeader, 0);
    for (const g of activeGroups(ctx.world)) for (const id of g.memberIds) if (ctx.world.members[id]) ctx.world.members[id]!.status.daspo = null;
    const before = structuredClone({ groups: ctx.world.groups, members: ctx.world.members, inbox: ctx.world.inbox });
    bannedMonth(ctx);
    showBanners(ctx);
    expect({ groups: ctx.world.groups, members: ctx.world.members, inbox: ctx.world.inbox }).toEqual(before);
  });

  it('a save from before knows nothing: nobody is forgotten for what nobody had written down', () => {
    const { ctx, group, first } = scene();
    delete group.banned;
    later(ctx, 200);
    expect(treatmentOf(ctx.world, plain, group, first)).toBe('waiting');
    bannedMonth(ctx);
    expect([group.banned!.since, first.status.morale]).toEqual([ctx.world.date, 50]);
    later(ctx, cfg.forgottenDays);
    expect(treatmentOf(ctx.world, plain, group, first)).toBe('forgotten');
  });

  it('what has been done is in the save', () => {
    const { ctx, group, first } = scene();
    help(ctx, 'visit', first.id);
    help(ctx, 'banner');
    const file = JSON.parse(JSON.stringify(createSaveFile(ctx.world)));
    const parsed = parseSaveFile(file) as unknown as { world: typeof ctx.world };
    expect(parsed.world.groups[group.id]!.banned).toEqual(group.banned);
  });

  it('same seed, same gestures', () => {
    const data = quiet((d) => Object.assign(d.balance.banned.npc, { base: 0.5, care: 0.3 }));
    const run = () => {
      const { ctx, group } = scene('card-holder', 4, data);
      for (let i = 0; i < 8; i++) {
        later(ctx, 30);
        bannedMonth(ctx);
      }
      return group.banned;
    };
    expect(run()).toEqual(run());
  });

  it('the memory starts with the first DASPO', () => {
    const { ctx, group } = scene();
    expect(group.banned).toEqual({ since: ctx.world.date, all: {}, people: {}, recent: [] });
  });
});

describe('in the events', () => {
  const is = (ctx: TestContext, c: unknown) => evaluateCondition(ctx, conditionSchema.parse({ type: 'banned', ...(c as object) }) as Condition, noScope);
  const event = (actor: object) => eventDefSchema.parse({ id: 'x-banned', phase: 'morning', actors: { out: { pick: 'groupMember', ...actor } }, conditions: [] }) as EventDef;
  const picks = (ctx: TestContext, actor: object) => prepareEvent(ctx, event(actor))?.actors['out'];

  it('the condition counts the others, never the protagonist', () => {
    const { ctx, p, group } = scene('card-holder', 2);
    ban(ctx, p);
    expect([is(ctx, { min: 2 }), is(ctx, { min: 3 })]).toEqual([true, false]);
    expect(bannedParams(ctx.world, group)).toEqual({ bannedCount: 2 });
  });

  it('forgotten means that nobody has ever been in touch', () => {
    const { ctx, out, first } = scene(ROLE.groupLeader, 2);
    help(ctx, 'visit', first.id);
    expect([is(ctx, { state: 'supported' }), is(ctx, { state: 'forgotten' })]).toEqual([true, false]);
    later(ctx, cfg.forgottenDays);
    expect([is(ctx, { state: 'supported' }), is(ctx, { state: 'forgotten' })]).toEqual([false, true]);
    expect(picks(ctx, { banned: true, bannedState: 'forgotten' })).toBe(out[1]!.id);
  });

  it('picks who is out, or who is not', () => {
    const { ctx, first } = scene();
    expect(picks(ctx, { banned: true })).toBe(first.id);
    expect(picks(ctx, { banned: false })).not.toBe(first.id);
    expect(picks(ctx, { banned: true, bannedState: 'supported' })).toBeUndefined();
  });

  it('a banner already decided counts as done, unless it is about him', () => {
    const { ctx, p } = scene(ROLE.groupLeader, 1);
    ban(ctx, p);
    help(ctx, 'banner');
    const within = { gestureWithin: { kind: 'banner', days: 10 } };
    expect([is(ctx, within), is(ctx, { own: 'supported', ...within })]).toEqual([true, false]);
    homeMatch(ctx);
    expect(is(ctx, { own: 'supported', ...within })).toBe(true);
    later(ctx, 11);
    expect(is(ctx, within)).toBe(false);
  });

  it('a gesture can be for him, for an actor or for all; the schema refuses the ones that make no sense', () => {
    const { ctx, p, group, first } = scene('card-holder');
    ban(ctx, p);
    applyEffect(ctx, effectSchema.parse({ type: 'bannedGesture', kind: 'job', target: 'protagonist' }), noScope);
    applyEffect(ctx, effectSchema.parse({ type: 'bannedGesture', kind: 'visit', target: 'out' }), { actors: { out: first.id }, params: {} });
    expect([lastGesture(group, p)?.kind, lastGesture(group, first)?.kind]).toEqual(['job', 'visit']);
    expect(effectSchema.safeParse({ type: 'bannedGesture', kind: 'visit' }).success).toBe(false);
    expect(effectSchema.safeParse({ type: 'bannedGesture', kind: 'banner', target: 'out' }).success).toBe(false);
  });
});

describe('on the screen', () => {
  it('who has been left alone comes first, with the reasons said once', () => {
    const { ctx, group, out } = scene(ROLE.groupLeader, 3);
    later(ctx, cfg.forgottenDays);
    help(ctx, 'visit', out[0]!.id);
    group.treasury = 0;
    const view = getBannedView(ctx.world, plain)!;
    expect(view.people.map((x) => x.treatment)).toEqual(['forgotten', 'forgotten', 'supported']);
    expect(sharedNotes(view.people)).toEqual([{ key: 'error.banned.noMoney', kinds: ['collection'] }]);
    expect(view.forAll.map((g) => g.kind)).toEqual(['banner', 'collection']);
    for (const g of view.people.flatMap((x) => x.gestures)) expect(BANNED_GESTURES).toContain(g.kind);
  });

  it('the tab of the group opens also for who can only go and see them, when there is somebody', () => {
    const open = (n: number) => {
      const { ctx } = scene('card-holder', n);
      return openTabs(getJusticeView(ctx.world, plain));
    };
    expect([open(0).includes('group'), open(1).includes('group')]).toEqual([false, true]);
  });

  it('without a group there is nothing', () => {
    const { ctx, p } = scene('card-holder', 1);
    ban(ctx, p);
    removeMemberFromGroup(ctx, p.id, 'quit');
    p.career.affiliatedGroupId = null;
    expect([getBannedView(ctx.world, plain), getJusticeView(ctx.world, plain).protagonist.treatment]).toEqual([null, null]);
  });
});
