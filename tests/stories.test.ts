/** Stories in several decisions with the same people, and the single events of levels 2-5 (M10, blocks C, D and E). */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import type { World } from '@/core/world';
import { walkEffects } from '@/data/contentRefs';
import { ROLE } from '@/data/schemas/content';
import type { Effect, EventDef } from '@/data/schemas/events';
import { eventDef, eventNeeds, fireEvent, prepareEvent, resolveDecision, runScheduled, triggerEvent } from '@/sim/events/engine';
import { getRivalry } from '@/sim/rivals/relations';
import { removeMemberFromGroup } from '@/sim/group/membership';
import { getProtagonist } from '@/sim/members/people';
import { setRelation } from '@/sim/members/relations';
import { memberLevel } from '@/sim/career/roles';
import { as, ourMatches, setup, US } from './clubHelpers';
import { checkTexts } from './goalsHelpers';
import { realData, type TestContext } from './helpers';
import { withReasons } from './pastHelpers';

const data = realData();
const STORIES = data.events.filter((e) => e.id.startsWith('st-'));
const SINGLES = data.events.filter((e) => /^(ld|bd|dp|yr|pa|bg|ou)-/.test(e.id));
const storyOf = (id: string): string => id.split('-').slice(0, 2).join('-');
const chainsOf = (effects: readonly Effect[]): Extract<Effect, { type: 'chain' }>[] => {
  const out: Extract<Effect, { type: 'chain' }>[] = [];
  walkEffects([...effects], (e) => void (e.type === 'chain' && out.push(e)));
  return out;
};

/** The jobs of who can get this event. */
function rolesFor(def: EventDef): string[] {
  const job = def.conditions.find((c) => c.type === 'role');
  return job?.type === 'role' && job.has !== false ? job.roles : [roleFor(def)];
}
function roleFor(def: EventDef): string {
  const job = def.conditions.find((c) => c.type === 'role');
  if (job?.type === 'role' && job.has !== false) return job.roles[0]!;
  const level = def.conditions.find((c) => c.type === 'level');
  const min = level?.type === 'level' ? (level.min ?? 0) : 0;
  return min >= 5 ? ROLE.groupLeader : min >= 4 ? ROLE.boardMember : 'trip-organizer';
}

const bases = new Map<string, string>();
/** Ten years into a career with that job, a friend at hand, a rival as the next opponent. */
function scene(roleId: string, seed = 1): TestContext {
  const ctx = setup(data, 7);
  let base = bases.get(roleId);
  if (!base) {
    const { p, group } = as(ctx, roleId);
    p.career.startedOn = addDays(ctx.world.date, -3650);
    p.personalMoney = 900;
    group.treasury = 5000;
    group.legalFund = 900;
    group.merch.stock.scarf = 20;
    group.merch.sold.scarf = 5;
    // Somebody has just come in; everybody else has been there for a while.
    const green = group.memberIds.filter((id) => id !== p.id && memberLevel(data, ctx.world.members[id]!) === 1);
    ctx.world.members[green.at(-1)!]!.yearsInGroup = 0;
    setRelation(ctx.world, p.id, green[0]!, 45);
    for (const id of group.memberIds.slice(0, 6)) if (id !== p.id) setRelation(ctx.world, p.id, id, 45);
    const rival = ourMatches(ctx.world).find((m) => ['rival', 'hatred'].includes(getRivalry(ctx.world, data, US, m.home === US ? m.away : m.home).type));
    ctx.setDate(addDays(rival!.date, -4));
    p.career.lastMatch = { matchId: 'm-x', date: addDays(ctx.world.date, -1), home: true, opponentId: rival!.home === US ? rival!.away : rival!.home, outcome: 'win', attended: true };
    ctx.world.inbox = [];
    bases.set(roleId, (base = JSON.stringify(ctx.world)));
  }
  Object.assign(ctx.world, JSON.parse(base) as World);
  ctx.rng.float();
  for (let i = 0; i < seed; i++) ctx.rng.float();
  return ctx;
}

/** Fires it as it comes in the game: the first step by itself, the others with the people of the story. */
function fire(ctx: TestContext, def: EventDef): string {
  withReasons(ctx, def);
  // Who has left the group is named by the first step.
  const before = def.phase === 'chain' && eventNeeds(data, def).includes('former') ? { actors: {}, params: { former: 'Aldo Neri', former_g: 'm' }, eventId: def.id } : undefined;
  const scope = prepareEvent(ctx, def, before);
  expect(scope, `${def.id} can come out`).not.toBeNull();
  fireEvent(ctx, def, scope!);
  const pending = ctx.world.events.pending.find((d) => d.eventId === def.id);
  expect(pending, def.id).toBeDefined();
  return pending!.messageId;
}
const waiting = (ctx: TestContext): string[] => ctx.world.events.pending.map((d) => d.eventId);
const over = (ctx: TestContext, story: string): number => ctx.world.inbox.filter((m) => m.titleKey === `event.${story}-over.title`).length;
function untilDue(ctx: TestContext): void {
  const [next] = ctx.world.events.scheduled;
  expect(next).toBeDefined();
  ctx.setDate(next!.runOn);
  runScheduled(ctx);
}

describe('stories', () => {
  it('every road goes forward, to a step without a next one', () => {
    const heads = STORIES.filter((e) => e.phase !== 'chain');
    expect(new Set(STORIES.map((e) => storyOf(e.id))).size).toBe(heads.length);
    const reached = new Set<string>();
    const walk = (def: EventDef, seen: string[]): void => {
      expect(seen, 'no way back').not.toContain(def.id);
      reached.add(def.id);
      for (const choice of def.choices)
        for (const next of chainsOf(choice.effects)) {
          expect(storyOf(next.eventId)).toBe(storyOf(def.id));
          expect(next.otherwise, `${def.id}/${choice.id}: how it ends if it cannot go on`).toEqual([{ type: 'message', key: `event.${storyOf(def.id)}-over` }]);
          expect(next.delayDays).toBeGreaterThan(5);
          walk(eventDef(data, next.eventId)!, [...seen, def.id]);
        }
    };
    heads.forEach((e) => walk(e, []));
    expect([...reached].sort()).toEqual(STORIES.map((e) => e.id).sort());
    for (const e of heads) expect(e.repeatable, e.id).toBeFalsy();
  });

  it.each(STORIES.map((e) => [e.id, e] as const))('%s: from every choice either the next step, or the end', (_, def) => {
    for (const choice of def.choices)
      for (const seed of [1, 2]) {
        const ctx = scene(roleFor(def), seed);
        expect(resolveDecision(ctx, fire(ctx, def), choice.id)).toEqual({ ok: true });
        const next = chainsOf(choice.effects)[0];
        expect(ctx.world.events.scheduled).toHaveLength(next ? 1 : 0);
        if (next) {
          const cast = ctx.world.events.scheduled[0]!.scope.actors;
          untilDue(ctx);
          expect(waiting(ctx), `${def.id}/${choice.id}`).toEqual([next.eventId]);
          const now = ctx.world.events.pending[0]!.scope;
          // The same people, to the end.
          for (const [name, id] of Object.entries(now.actors)) if (cast[name]) expect(id, name).toBe(cast[name]);
          expect(over(ctx, storyOf(def.id))).toBe(0);
        }
        checkTexts(ctx);
      }
  });

  const going = STORIES.filter((e) => e.choices.some((c) => chainsOf(c.effects).length > 0));
  it.each(going.map((e) => [e.id, e] as const))('%s: if one of them leaves the group, or he does, it is closed with a word', (_, def) => {
    const choice = def.choices.find((c) => chainsOf(c.effects).length > 0)!;
    const next = eventDef(data, chainsOf(choice.effects)[0]!.eventId)!;
    const needed = next.conditions.flatMap((c) => (c.type === 'inGroup' ? [c.actor] : []));
    expect(needed.length).toBeGreaterThan(0);
    for (const gone of [...needed, 'himself']) {
      const ctx = scene(roleFor(def));
      resolveDecision(ctx, fire(ctx, def), choice.id);
      const id = gone === 'himself' ? ctx.world.protagonistId : ctx.world.events.scheduled[0]!.scope.actors[gone];
      // Somebody who comes in later: nobody to lose yet.
      if (!id) continue;
      removeMemberFromGroup(ctx, id, 'lifeEvent');
      ctx.world.inbox = [];
      untilDue(ctx);
      expect(waiting(ctx), `${def.id}, without ${gone}`).toEqual([]);
      expect(ctx.world.events.scheduled).toEqual([]);
      expect(over(ctx, storyOf(def.id)), `${def.id}, without ${gone}`).toBe(1);
      checkTexts(ctx);
    }
  });

  it('a step waits for nobody: with another job by then, it is closed too', () => {
    for (const def of going.filter((e) => e.leaderOnly)) {
      const ctx = scene(ROLE.groupLeader);
      resolveDecision(ctx, fire(ctx, def), def.choices.find((c) => chainsOf(c.effects).length > 0)!.id);
      getProtagonist(ctx.world).roles = ['active-member'];
      untilDue(ctx);
      expect(waiting(ctx)).toEqual([]);
      expect(over(ctx, storyOf(def.id))).toBe(1);
    }
  });
});

describe('a story about two people of the same level', () => {
  it('is over once he is above the others', () => {
    for (const id of ['st-peer-both', 'st-peer-work', 'st-peer-slip'].filter((e) => eventDef(data, e))) {
      const def = eventDef(data, id)!;
      const ctx = scene(roleFor(def));
      resolveDecision(ctx, fire(ctx, def), def.choices.find((c) => chainsOf(c.effects).length > 0)!.id);
      getProtagonist(ctx.world).roles = [ROLE.boardMember];
      untilDue(ctx);
      expect(waiting(ctx), id).toEqual([]);
      expect(over(ctx, 'st-peer'), id).toBe(1);
    }
  });
});

describe('who does not answer', () => {
  it('gets a choice that asks for nothing he may not have', () => {
    for (const def of [...STORIES, ...SINGLES]) {
      const choice = def.choices.find((c) => c.id === def.defaultChoice)!;
      expect(choice.requires, `${def.id}/${choice.id}`).toEqual([]);
    }
  });
});

describe('single events of levels 2-5', () => {
  it.each(SINGLES.map((e) => [e.id, e] as const))('%s: comes out for who it is meant for, and every choice can be taken', (_, def) => {
    let shown = 0;
    const jobs = rolesFor(def);
    // Every choice with the first job, and the event with all the others.
    for (const [choice, job] of [...def.choices.map((c) => [c, jobs[0]!] as const), ...jobs.slice(1).map((j) => [def.choices[0]!, j] as const)]) {
      const ctx = scene(job);
      withReasons(ctx, def);
      const start = ctx.world.date;
      // Some want a season, or a day of the week: within a year there must be one.
      for (let d = 0; d < 365 && !waiting(ctx).length; d += 1) {
        ctx.setDate(addDays(start, d));
        getProtagonist(ctx.world).career.lastMatch!.date = ctx.world.date;
        const scope = prepareEvent(ctx, def);
        if (scope) fireEvent(ctx, def, scope);
      }
      const pending = ctx.world.events.pending.find((e) => e.eventId === def.id);
      expect(pending, `${def.id} can come out, ${job}`).toBeDefined();
      expect(resolveDecision(ctx, pending!.messageId, choice.id), choice.id).toEqual({ ok: true });
      checkTexts(ctx);
      shown += 1;
    }
    expect(shown).toBeGreaterThanOrEqual(3);
  });

  it('a newcomer is somebody who has just come in, and there may be none', () => {
    const def = eventDef(data, 'dp-newcomer-alone')!;
    const ctx = scene(roleFor(def));
    const { actors } = prepareEvent(ctx, def)!;
    expect(ctx.world.members[actors.new!]!.yearsInGroup).toBe(0);
    for (const m of Object.values(ctx.world.members)) m.yearsInGroup = Math.max(1, m.yearsInGroup);
    expect(prepareEvent(ctx, def)).toBeNull();
  });

  it('never to who is not there yet, nor to who has gone past it', () => {
    const outside = scene('active-member');
    const leader = scene(ROLE.groupLeader);
    for (const def of SINGLES) {
      expect(prepareEvent(outside, def), def.id).toBeNull();
      if (def.id.startsWith('dp-')) expect(prepareEvent(leader, def), def.id).toBeNull();
      if (def.id.startsWith('ld-')) expect(def.leaderOnly, def.id).toBe(true);
    }
    expect(triggerEvent(outside, 'st-heir-ask')).toBe(false);
  });
});
