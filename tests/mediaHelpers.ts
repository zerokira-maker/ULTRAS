/** Shared by the tests of media and social (M7, block 6): events, roles and luck under control. */
import { expect } from 'vitest';
import { executeCommand } from '@/core/commands';
import { addDays } from '@/core/date';
import type { World } from '@/core/world';
import { addAgendaEntry } from '@/core/agenda';
import type { GameData } from '@/data/loader';
import { paramsOfKeys } from '@/data/textCatalog';
import { ROLE } from '@/data/schemas/content';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { assignRole, removeRole } from '@/sim/career/roles';
import type { ClashRecord } from '@/sim/clashes/types';
import { missingParams } from '@/sim/events/context';
import type { Match } from '@/sim/football/types';
import type { Group } from '@/sim/group/types';
import { mediaSystem } from '@/sim/media/system';
import { getProtagonist } from '@/sim/members/people';
import type { Protagonist } from '@/sim/members/types';
import { ourMatches, US } from './clubHelpers';
import { dataWith, realData, testContext, type TestContext } from './helpers';

const MSG = ['mediaMsg'].join('');
const NEWS = ['news', 'media', ''].join('.');

/** No content, nobody posts or speaks for us, no post goes wrong or viral, unless a test wants it. */
export function mediaData(mutate: (d: GameData) => void = () => undefined): GameData {
  return dataWith((d) => {
    d.events = [];
    d.tasks = [];
    const m = d.balance.media;
    m.npc.gapDays = 100_000;
    for (const s of Object.keys(m.npc.chance) as (keyof typeof m.npc.chance)[]) m.npc.chance[s] = 0;
    for (const t of Object.values(m.posts.tones)) t.crisis = 0;
    m.posts.viral.chance = 0;
    mutate(d);
  });
}

export const setup = (data: GameData, seed = 7): TestContext => testContext(data, seed, { followedClubId: US });

const ALL = ['social-media-manager', 'communications-head', 'vice-leader', 'group-leader'];

/** The protagonist in a group with this role; whoever held it steps down. */
export function as(ctx: TestContext, roleId: string): { p: Protagonist; group: Group } {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  grantProtagonistRole(ctx, 'card-holder');
  p.joinedOn = addDays(world.date, -3000);
  const group = world.groups[p.groupId!]!;
  if (roleId !== 'card-holder') {
    for (const id of [...(group.roles[roleId] ?? [])]) if (id !== p.id) removeRole(world, data, id, roleId);
    grantProtagonistRole(ctx, roleId);
  }
  return { p, group };
}

/** Only these members run page and voice of the group: role -> member of the group (a leader stays). */
export function staff(ctx: TestContext, group: Group, roleId: string): string {
  const { world, data } = ctx;
  for (const r of ALL.slice(0, 2)) for (const id of [...(group.roles[r] ?? [])]) removeRole(world, data, id, r);
  const leader = group.roles[ROLE.groupLeader]?.[0];
  const id = group.memberIds.find((m) => m !== world.protagonistId && m !== leader)!;
  assignRole(world, data, id, roleId, group.id);
  return id;
}

export const send = (ctx: TestContext, type: string, more: object = {}) => executeCommand(ctx, { type, ...more });
export const post = (ctx: TestContext, topic = 'community', tone = 'sober') => send(ctx, 'publishPost', { topic, tone });
export const state = (ctx: TestContext, subject = 'club', stance = 'firm') => send(ctx, 'issueStatement', { subject, stance });
export const error = (key: string) => ({ ok: false, errorKey: `error.media.${key}` });

export const later = (ctx: TestContext, days: number): void => ctx.setDate(addDays(ctx.world.date, days));

/** Moves on day by day, the media system only (week end every 7 days). */
export function days(ctx: TestContext, n: number): void {
  for (let i = 1; i <= n; i++) {
    if (i % 7 === 0) mediaSystem.onWeekEnd!(ctx);
    later(ctx, 1);
    mediaSystem.onDayStart!(ctx);
  }
}

/** Our next match at home or away is `inDays` days from now: the agenda has nothing else. */
export function bringMatch(ctx: TestContext, home: boolean, inDays: number): Match {
  const m = ourMatches(ctx.world, home).find((x) => !x.result)!;
  m.date = addDays(ctx.world.date, inDays);
  ctx.world.agenda = [];
  addAgendaEntry(ctx.world, { date: m.date, kind: 'match', labelKey: 'x', params: {}, refId: m.id });
  return m;
}

export function fight(ctx: TestContext, group: Group, id = 'clash-1', opponentClubId = 'romula'): ClashRecord {
  const record = {
    id,
    date: ctx.world.date,
    context: { groupId: group.id, opponentClubId, place: 'station' },
    resolution: 'defeat',
  } as ClashRecord;
  ctx.world.clashes.history.push(record);
  return record;
}

export const fined = (ctx: TestContext, id = 'sanction-1'): void =>
  void ctx.world.clubs[US]!.sanctions.push({ id, date: ctx.world.date, kind: 'fine', amount: 1000, matches: 0 });

const { text } = realData();
const needs = (key: string, params: object) => missingParams(paramsOfKeys(text, [key]), params as never);

/** Every text written so far exists and has its params. */
export function checkTexts({ world }: { world: Readonly<World> }): void {
  const texts = [
    ...world.inbox.filter((m) => m.titleKey.startsWith(MSG)).flatMap((m) => [m.titleKey, m.bodyKey].map((k) => [k, m.params] as const)),
    ...world.news.filter((n) => n.titleKey.startsWith(NEWS)).flatMap((n) => [n.titleKey, n.bodyKey].map((k) => [k, n.params] as const)),
    ...world.media.posts.map((p) => [p.textKey, p.params] as const),
    ...world.media.statements.flatMap((s) => [s.titleKey, s.bodyKey].map((k) => [k, s.params] as const)),
  ];
  for (const [key, params] of texts) {
    expect(text.known[key], key).toBe(1);
    expect(needs(key, params), key).toEqual([]);
  }
}

const strip = (key: string, ns: string): string => key.slice(ns.length).replace(/\.title(\.v\d+)?$/, '');

/** Names of the media messages received, oldest first. */
export function told(ctx: { world: Readonly<World> }): string[] {
  checkTexts(ctx);
  return ctx.world.inbox.filter((m) => m.titleKey.startsWith(`${MSG}.`)).map((m) => strip(m.titleKey, `${MSG}.`));
}

/** Names of the media news written by the engine, oldest first. */
export function printed(ctx: { world: Readonly<World> }): string[] {
  checkTexts(ctx);
  return ctx.world.news.filter((n) => n.titleKey.startsWith(NEWS)).map((n) => strip(n.titleKey, NEWS));
}
