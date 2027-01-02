/**
 * The factions ask, press and react (sez. 11). Only in the protagonist's group.
 *
 *   askSomething (monthly)   the strongest faction without the leader may come with a demand: who leads the group
 *                            answers it; who does not can only take a side, and the leader decides
 *   answerDemand             the answer moves the faction's mood, its relations with the leader, and what was asked
 *   feelMoods (monthly)      a mood weighs on morale and on what they think of the leader, then fades
 *   reactToClash             the young do not forgive a retreat, the old guard does not forgive the arrests;
 *                            how it was fought weighs on everybody, on the old guard most (honour.ts)
 *
 * Mood: Faction.mood, -3..3 (missing = 0); a bad one makes a split likelier (split.ts). Numbers: balance group.demands.
 * The draws are pure lots. Decisions go through the inbox like those of the clashes (sim/events/engine.ts).
 */
import type { CommandResult } from '@/core/commands';
import { addDays, diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { newId, type InboxMessage, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { memberLevel } from '@/sim/career/roles';
import { moveCash } from '@/sim/economy/ledger';
import { clamp, lot, round1 } from '@/sim/football/math';
import { fullName, getProtagonist } from '@/sim/members/people';
import { changeRelation, getRelation } from '@/sim/members/relations';
import { honourPull } from './honour';
import { groupLeaderId, protagonistGroupId } from './queries';
import { DEMAND_KINDS, type Faction, type FactionDemand, type FactionMood, type Group } from './types';

const MSG = ['factionMsg'].join('.');
const ANSWERS = ['accept', 'half', 'refuse'] as const;
const SIDES = ['back', 'stay', 'against'] as const;
type Answer = (typeof ANSWERS)[number];

export function moodOf(data: GameData, f: Pick<Faction, 'mood'>): FactionMood {
  const m = f.mood ?? 0;
  const { bad, worst } = data.balance.group.demands.moods;
  return m <= worst ? 'hostile' : m <= bad ? 'unhappy' : m >= -bad ? 'pleased' : 'calm';
}

export function shiftMood(f: Faction, delta: number): void {
  f.mood = round1(clamp((f.mood ?? 0) + delta, -3, 3));
}

const ownGroup = (world: World): Group | undefined => {
  const id = protagonistGroupId(world);
  return id && getProtagonist(world).groupId === id ? world.groups[id] : undefined;
};

const factionsOf = (world: World, group: Group): Faction[] =>
  group.factionIds.map((id) => world.factions[id]).filter((f): f is Faction => f !== undefined);

/** Everything that happens once a month, after the factions are drawn again. */
export function monthOfFactions(ctx: SimContext, group: Group): void {
  if (ownGroup(ctx.world)?.id !== group.id) return;
  feelMoods(ctx, group);
  askSomething(ctx, group);
}

/** The old guard looks at how things are done more than the others do. */
const honourShare = (data: GameData, f: Faction): number => (f.kind === 'oldGuard' ? data.balance.honour.weights.mood.oldGuard : 1);

function feelMoods({ world, data }: SimContext, group: Group): void {
  const cfg = data.balance.group.demands;
  const leader = groupLeaderId(group);
  const honour = honourPull(data, group) * data.balance.honour.weights.mood.month;
  for (const f of factionsOf(world, group)) {
    const mood = f.mood ?? 0;
    if (mood !== 0) weigh(f, mood);
    if (honour !== 0) shiftMood(f, honour * honourShare(data, f));
  }

  function weigh(f: Faction, mood: number): void {
    for (const id of f.memberIds) {
      const m = world.members[id];
      if (!m) continue;
      m.status.morale = round1(clamp(m.status.morale + mood * cfg.monthly.morale, 0, 100));
      if (leader && id !== leader) changeRelation(world, id, leader, mood * cfg.monthly.relation);
    }
    f.mood = round1(Math.abs(mood) <= cfg.monthly.fade ? 0 : mood - Math.sign(mood) * cfg.monthly.fade);
  }
}

function askSomething(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.group.demands;
  const p = getProtagonist(world);
  const leader = groupLeaderId(group);
  if (group.demand || !leader || memberLevel(data, p) < 1) return;
  if (group.lastDemandOn && diffDays(group.lastDemandOn, world.date) < cfg.cooldownDays) return;
  const f = factionsOf(world, group).find((x) => x.strength >= cfg.minStrength && !x.memberIds.includes(leader) && x.leaderId !== p.id);
  const draw = (what: 'demand' | 'demandKind'): number => lot(world.seed, world.date, lotKey('factions', what), group.id);
  if (!f || draw('demand') >= cfg.chancePerMonth) return;
  const kinds = cfg.kindsOf[f.kind].filter((k) => k !== 'funds' || group.treasury >= cfg.minTreasury);
  const kind = kinds[Math.floor(draw('demandKind') * kinds.length)] ?? DEMAND_KINDS[0];
  const id = newId(world, 'demand');
  const leads = leader === p.id;
  const head = world.members[f.leaderId];
  const cost = kind === 'funds' ? costOf(data, group) : 0;
  const msg = pushMessage(ctx, {
    kind: 'decision',
    titleKey: `${MSG}.ask.${kind}.title`,
    bodyKey: `${MSG}.ask.${kind}.${leads ? 'leader' : 'member'}`,
    params: { faction: `$t(faction.the.${f.kind})`, head: head ? fullName(head) : '', cost },
    people: head ? [{ id: head.id, name: fullName(head) }] : [],
    important: true,
    refId: id,
  });
  group.demand = { id, factionId: f.id, kind, cost, askedOn: world.date, expiresOn: addDays(world.date, cfg.answerDays), messageId: msg.id };
  group.lastDemandOn = world.date;
}

const costOf = (data: GameData, group: Group): number => {
  const { share, max } = data.balance.group.demands.funds;
  return Math.round(Math.min(max, group.treasury * share) / 10) * 10;
};

export function pendingDemandOf(world: World, msg: Pick<InboxMessage, 'refId'>): { group: Group; demand: FactionDemand } | null {
  if (!msg.refId) return null;
  for (const group of Object.values(world.groups)) if (group.demand?.id === msg.refId) return { group, demand: group.demand };
  return null;
}

export function demandChoices(world: World, group: Group): { id: string; textKey: string; riskHint: null; available: boolean }[] {
  const ids: readonly string[] = groupLeaderId(group) === world.protagonistId ? ANSWERS : SIDES;
  return ids.map((id) => ({ id, textKey: `${MSG}.choice.${id}`, riskHint: null, available: true }));
}

/** What the leader does with it: the weight of the faction, what he thinks of its head, and who speaks up. */
function leaderAnswer({ world, data }: SimContext, group: Group, f: Faction, push: number): Answer {
  const cfg = data.balance.group.demands.leader;
  const leader = groupLeaderId(group);
  const rel = leader ? getRelation(world, leader, f.leaderId) / 100 : 0;
  const score =
    cfg.base + cfg.strength * f.strength + cfg.relation * rel + push + (lot(world.seed, world.date, lotKey('factions', 'answer'), f.id) - 0.5) * cfg.noise;
  return score >= cfg.accept ? 'accept' : score >= cfg.half ? 'half' : 'refuse';
}

/** `choiceId` null: nobody answered in time. */
export function answerDemand(ctx: SimContext, msg: InboxMessage, choiceId: string | null, auto: boolean): CommandResult {
  const { world, data } = ctx;
  const found = pendingDemandOf(world, msg);
  if (!found) return { ok: false, errorKey: 'error.events.decisionNotFound' };
  const { group, demand } = found;
  const cfg = data.balance.group.demands;
  const leads = groupLeaderId(group) === world.protagonistId;
  const id = choiceId ?? (leads ? 'refuse' : 'stay');
  const choice = demandChoices(world, group).find((c) => c.id === id);
  if (!choice) return { ok: false, errorKey: 'error.events.unknownChoice' };
  group.demand = null;
  msg.resolved = true;
  msg.read = true;
  msg.resolution = { choiceId: id, textKey: choice.textKey, auto };
  const f = world.factions[demand.factionId];
  // The faction broke up in the meantime: nobody is waiting any more.
  if (!f) return { ok: true };
  const me = world.protagonistId;
  const leader = groupLeaderId(group);
  let answer = id as Answer;
  if (!leads) {
    const side = cfg.side[id as (typeof SIDES)[number]];
    for (const m of f.memberIds) if (m !== me) changeRelation(world, me, m, side.faction);
    if (leader) changeRelation(world, me, leader, side.leader);
    answer = leaderAnswer(ctx, group, f, side.push);
  }
  const fx = cfg.answers[answer];
  shiftMood(f, fx.mood);
  for (const m of f.memberIds) {
    if (leader && m !== leader) changeRelation(world, m, leader, fx.relation);
    const member = world.members[m];
    if (member) member.status.morale = round1(clamp(member.status.morale + fx.morale, 0, 100));
  }
  // The others count what has been given away.
  for (const other of factionsOf(world, group)) if (other.id !== f.id && !(leader && other.memberIds.includes(leader))) shiftMood(other, fx.others);
  if (fx.share > 0) {
    if (demand.cost > 0) moveCash(world, data, group, 'eventsOut', -Math.round(demand.cost * fx.share));
    const s = group.stats;
    const e = cfg.effects[demand.kind];
    for (const k of ['respect', 'heat', 'publicImage', 'cohesion'] as const) s[k] = round1(clamp(s[k] + e[k] * fx.share, 0, 100));
  }
  const head = world.members[f.leaderId];
  pushMessage(ctx, {
    kind: 'info',
    titleKey: `${MSG}.${answer}.title`,
    bodyKey: `${MSG}.${answer}.${moodOf(data, f) === 'hostile' ? 'hostile' : 'body'}`,
    params: { faction: `$t(faction.the.${f.kind})`, head: head ? fullName(head) : '' },
    people: head ? [{ id: head.id, name: fullName(head) }] : [],
  });
  return { ok: true };
}

export function expireDemands(ctx: SimContext): void {
  for (const group of Object.values(ctx.world.groups)) {
    const { demand } = group;
    if (!demand || demand.expiresOn >= ctx.world.date) continue;
    const msg = ctx.world.inbox.find((m) => m.id === demand.messageId);
    if (!msg || !answerDemand(ctx, msg, null, true).ok) group.demand = null;
  }
}

export function reactToClash({ world, data }: SimContext, clashId: string): void {
  const c = world.clashes.history.find((x) => x.id === clashId);
  const group = ownGroup(world);
  if (!c || !group || c.context.groupId !== group.id) return;
  const cfg = data.balance.group.demands.clash;
  const won = c.resolution === 'win' || c.resolution === 'decisiveWin';
  const backedOff = c.resolution === 'withdrawn' || c.resolution === 'flight';
  for (const f of factionsOf(world, group)) {
    if (f.kind === 'youth' && (won || backedOff)) shiftMood(f, won ? cfg.won : cfg.backedOff);
    if (f.kind === 'oldGuard' && c.arrested >= cfg.arrests) shiftMood(f, cfg.arrested);
    if (c.honour?.delta) shiftMood(f, c.honour.delta * data.balance.honour.weights.mood.deed * honourShare(data, f));
  }
}
