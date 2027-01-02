/** Shared by the tests of the club (M7, block 5): events, roles and matches under control. */
import { expect } from 'vitest';
import { executeCommand } from '@/core/commands';
import { addDays } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { paramsOfKeys } from '@/data/textCatalog';
import { ROLE } from '@/data/schemas/content';
import { eventDefSchema, type EventDef } from '@/data/schemas/events';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { removeRole } from '@/sim/career/roles';
import { clubAffairs } from '@/sim/club/state';
import { clubSystem } from '@/sim/club/system';
import { missingParams } from '@/sim/events/context';
import { allMatches } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import type { Protagonist } from '@/sim/members/types';
import { dataWith, realData, testContext, type TestContext } from './helpers';

export const US = 'bolognia';
const MSG = ['clubMsg'].join('');

const chained = (id: string, choices: { id: string; effects: unknown[] }[], defaultChoice: string): EventDef =>
  eventDefSchema.parse({ id, phase: 'chain', repeatable: true, cooldownDays: 0, important: true, expiresInDays: 9, choices, defaultChoice }) as EventDef;

/** The three decisions fired from code, as the content defines them. */
export const CLUB_EVENTS: EventDef[] = [
  chained(
    'club-closure-leader',
    (['outside', 'home'] as const).map((choice) => ({ id: choice, effects: [{ type: 'closureChoice', choice }] })),
    'home',
  ),
  chained(
    'club-closure-member',
    [
      { id: 'go', effects: [{ type: 'closureAttend', attend: true }] },
      { id: 'stay', effects: [{ type: 'closureAttend', attend: false }] },
    ],
    'stay',
  ),
  chained(
    'club-campaign-vote',
    (['yes', 'no', 'abstain'] as const).map((vote) => ({ id: vote, effects: [{ type: 'campaignVote', vote }] })),
    'abstain',
  ),
];

/** No other event, no task, no NPC initiative, no noise in the ballots, unless a test wants them. */
export function clubData(mutate: (d: GameData) => void = () => undefined): GameData {
  return dataWith((d) => {
    d.events = structuredClone(CLUB_EVENTS);
    d.tasks = [];
    const c = d.balance.club;
    c.npc.requestChance = 0;
    c.npc.campaignChance = 0;
    c.npc.vote.noise = 0;
    c.closure.incident.chance = 0;
    d.balance.matchday.sanctions.repeat.chance = 0;
    Object.assign(d.balance.dealings.offer, { first: 0, next: 0 });
    mutate(d);
  });
}

export function setup(data: GameData, seed = 7): TestContext {
  const ctx = testContext(data, seed, { followedClubId: US });
  clubAffairs(ctx.world, data);
  return ctx;
}

/** The protagonist in a group with this role; who held it steps down. */
export function as(ctx: TestContext, roleId: string): { p: Protagonist; group: Group } {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  grantProtagonistRole(ctx, 'card-holder');
  p.joinedOn = addDays(world.date, -3000);
  p.status.respect = 50;
  p.career.standPosition = 'curva-core';
  const group = world.groups[p.groupId!]!;
  if (roleId !== 'card-holder') {
    if (roleId !== ROLE.boardMember)
      for (const id of [...(group.roles[roleId] ?? [])]) if (id !== p.id) removeRole(world, data, id, roleId);
    grantProtagonistRole(ctx, roleId);
  }
  return { p, group };
}

export const send = (ctx: TestContext, type: string, more: object = {}) => executeCommand(ctx, { type, ...more });
export const error = (key: string) => ({ ok: false, errorKey: `error.club.${key}` });
export const affairs = (ctx: { world: World }) => ctx.world.clubAffairs!;
export const relation = (ctx: { world: World }, group: Group) => ctx.world.clubs[US]!.relationWithGroups[group.id] ?? 0;
export const setRelation = (ctx: { world: World }, group: Group, value: number) => {
  ctx.world.clubs[US]!.relationWithGroups[group.id] = value;
};
const { text } = realData();
const NEWS = ['news', 'clubLife', ''].join('.');

/** Names of the club messages received, oldest first. Every param their texts use (and the news') must be there. */
export function told(ctx: { world: Readonly<World> }): string[] {
  const messages = ctx.world.inbox.filter((m) => m.titleKey.startsWith(`${MSG}.`));
  for (const m of [...messages, ...ctx.world.news.filter((n) => n.titleKey.startsWith(NEWS))])
    expect(missingParams(paramsOfKeys(text, [m.titleKey, m.bodyKey]), m.params ?? {}), m.bodyKey).toEqual([]);
  return messages.map((m) => m.titleKey.slice(MSG.length + 1).replace(/\.title(\.v\d+)?$/, ''));
}

/** Moves on day by day, the club system only. */
export function days(ctx: TestContext, n: number): void {
  for (let i = 0; i < n; i++) {
    ctx.setDate(addDays(ctx.world.date, 1));
    clubSystem.onDayStart!(ctx);
  }
}

export function ourMatches(world: World, home?: boolean): Match[] {
  return [...allMatches(world)]
    .map((l) => l.match)
    .filter((m) => (home !== false && m.home === US) || (home !== true && m.away === US))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/**
 * Plays the first `rounds` rounds of our table on paper: we lose (or win) every match, the others
 * draw. Leaves the date on the day after the last one.
 */
export function playRounds(ctx: TestContext, rounds: number, ours: 'win' | 'loss' = 'loss'): void {
  const table = ctx.world.football.leagues.flatMap((l) => l.tables).find((t) => t.clubIds.includes(US))!;
  for (const round of table.rounds.slice(0, rounds)) {
    for (const m of round.matches) {
      const home = m.home === US ? ours === 'win' : m.away === US ? ours !== 'win' : null;
      m.result = {
        home: home === true ? 2 : home === null ? 1 : 0,
        away: home === false ? 2 : home === null ? 1 : 0,
        aet: false,
        pens: null,
        winnerId: null,
      };
    }
    ctx.setDate(addDays(round.date, 1));
  }
}

/** An engine on the prepared world (the world is cloned). */
export const engineOf = (ctx: TestContext): GameEngine => GameEngine.fromWorld(ctx.world, ctx.data);
export const worldOf = (engine: GameEngine): World => engine.world as World;

export function engineDays(engine: GameEngine, until: string): void {
  for (let i = 0; i < 400 && engine.world.date < until; i++) engine.advanceOneDay();
  if (engine.world.date < until) throw new Error(`engineDays: ${until} not reached`);
}
