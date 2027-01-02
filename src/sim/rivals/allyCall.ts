/**
 * A fanbase we are friends with calls: it wants our people against a rival of theirs, in its city. Once or twice a season.
 * Numbers and rules: src/data/schemas/honourBalance.ts (`allyCall`). State: world.diplomacy.call, one at a time, about the
 * group that deals with our ties. Every outcome is a lot(); the engine RNG only fights and picks the wording.
 *
 *   stepAllyCall(ctx)            day start (rivals system): a new call, a missing answer, the morning of the day
 *   answerAllyCall(ctx, answer)  the protagonist's answer (effect allyCall of the events hn-call-*)
 *   closeAllyCall(ctx, clashId)  the fight is over ('clash:resolved'): we were there, or we left them on their own
 *   {callDay} and {callCost} of the texts, while a call is open: ties.ts allyCallParams
 *
 * Who answers: the protagonist who leads the group or has the area `allies` directly (hn-call-leader). Else the leader, on his
 * own, after hearing the head of external relations when that is the protagonist (hn-call-advice). Who is below and hears
 * that the group is going chooses for himself (hn-call-member). On the morning who gave his word can still break it
 * (hn-call-day); an NPC keeps his. An event that is not there, or cannot fire, never blocks the call: an unasked yes is kept,
 * an unasked question is answered by the leader. The events tell what follows from his answers, the messages here (rivalsMsg.call)
 * only what nobody has told him: what the leader decided, how it ended.
 * Going costs the trip (trips.plan.groupShare of it) and is a real clash (sim/clashes/open.ts `jointWith`) with all its risks.
 */
import { addDays, dayOfMonth, month } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams, World } from '@/core/world';
import type { AllyAnswer } from '@/data/schemas/events';
import { memberLevel } from '@/sim/career/roles';
import { clubDistanceKm } from '@/sim/career/attendance';
import { isFight } from '@/sim/clashes/consequences';
import { openClash, protagonistCanBeThere } from '@/sim/clashes/open';
import { fanbaseNumbers, groupSize } from '@/sim/clashes/power';
import { curvaGroups } from '@/sim/curva/queries';
import { moveCash } from '@/sim/economy/ledger';
import { fireChainedEvent, withdrawDecision } from '@/sim/events/engine';
import { clubDef } from '@/sim/football/defs';
import { clamp, lot } from '@/sim/football/math';
import { changeHonour } from '@/sim/group/honour';
import { activeGroup, groupLeaderId, groupRunBy, protagonistGroupId, protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { defaultTransport, quote } from '@/sim/trips/plan';
import { changeRivalry, getRivalry } from './relations';
import { actingGroup, allyCallParams, isEnemy, isFriend } from './ties';
import { truceWith } from './truces';
import type { AllyCall, DiplomacyState } from './types';

const MSG = ['rivalsMsg', 'call'].join('.');
/** Chain events of the contents that ask the protagonist. */
const ASK = { leader: 'hn-call-leader', advice: 'hn-call-advice', day: 'hn-call-day', member: 'hn-call-member' } as const;
/** Levels 1-3: in the group, and nobody asks him what the group does. */
const MEMBER_LEVELS = { min: 1, max: 3 };

const state = (world: World): DiplomacyState => (world.diplomacy ??= { motion: null, nextMotionOn: null, restUntil: {} });

/* ------------------------------------------------------------------ who */

/** He answers for the group: he leads it, or his role decides on this. */
function protagonistAnswers(world: World, data: SimContext['data'], group: Group): boolean {
  const p = getProtagonist(world);
  if (p.groupId !== group.id) return false;
  return protagonistLeads(world, data, group.id) || p.roles.some((r) => data.balance.powers.areas.allies.direct.includes(r));
}

/** He can have his say, the leader decides. */
const protagonistAdvises = (world: World, data: SimContext['data'], group: Group): boolean =>
  !protagonistAnswers(world, data, group) && groupRunBy(world, data, 'allies') === group;

/* ------------------------------------------------------------- the call */

/** The days of this season on which somebody calls, if there is a reason to: 'month-day'. */
function callDays(world: World, data: SimContext['data']): string[] {
  const cfg = data.balance.honour.allyCall;
  const draw = (what: 'callCount' | 'callMonth' | 'callDay', i = 0): number => lot(world.seed, world.season, lotKey('rivals', what), i);
  const count = draw('callCount') < cfg.secondChance ? 2 : 1;
  return Array.from({ length: count }, (_, i) => `${cfg.months[Math.floor(draw('callMonth', i) * cfg.months.length)]}-${1 + Math.floor(draw('callDay', i) * 28)}`);
}

interface Candidate {
  friend: string;
  opponent: string;
  weight: number;
}

/** Who could call, and against whom: near enough to get there, and their enemy is no friend of ours, nor in truce with us, or about to be. */
function candidates({ world, data }: Pick<SimContext, 'world' | 'data'>, numbers: number): Candidate[] {
  const cfg = data.balance.honour.allyCall;
  const us = world.followedClubId;
  const clubs = Object.keys(world.clubs).sort();
  const out: Candidate[] = [];
  for (const friend of clubs) {
    const tie = friend === us ? 'neutral' : getRivalry(world, data, us, friend).type;
    if (!isFriend(tie) || clubDistanceKm(data, us, friend) > cfg.maxKm || curvaGroups(world, friend).length === 0) continue;
    const enemies = clubs.flatMap((id) => {
      if (id === us || id === friend || curvaGroups(world, id).length === 0) return [];
      const { type } = getRivalry(world, data, friend, id);
      if (!isEnemy(type) || isFriend(getRivalry(world, data, us, id).type) || truceWith(world, id) || world.truces?.ask?.clubId === id) return [];
      return [{ id, weight: type === 'hatred' ? cfg.hatredWeight : 1 }];
    });
    if (enemies.length === 0 || !defaultTransport(world, data, friend, numbers)) continue;
    // However many enemies they have, a friend calls as often as another.
    const all = enemies.reduce((sum, e) => sum + e.weight, 0);
    for (const e of enemies) out.push({ friend, opponent: e.id, weight: ((tie === 'twinned' ? 1 : cfg.friendlyWeight) * e.weight) / all });
  }
  return out;
}

function pickWeighted(list: Candidate[], u: number): Candidate | null {
  let left = u * list.reduce((sum, c) => sum + c.weight, 0);
  for (const c of list) if ((left -= c.weight) < 0) return c;
  return list.at(-1) ?? null;
}

const party = (people: number, { share, min, max }: { share: number; min: number; max: number }): number => clamp(Math.round(people * share), min, max);

/** The same fight, seen from today: who calls, for which day, at what price. Null when nobody has a reason to. */
function newCall(ctx: SimContext, group: Group): AllyCall | null {
  const { world, data } = ctx;
  const cfg = data.balance.honour.allyCall;
  const numbers = Math.min(groupSize(group), party(groupSize(group), cfg.numbers.own));
  const draw = (what: 'callPair' | 'callWhen'): number => lot(world.seed, world.date, lotKey('rivals', what));
  const found = pickWeighted(candidates(ctx, numbers), draw('callPair'));
  if (!found) return null;
  const days: string[] = [];
  for (let d = cfg.days.min; d <= cfg.days.max; d++) {
    const day = addDays(world.date, d);
    if (!world.agenda.some((e) => e.kind === 'match' && e.date === day)) days.push(day);
  }
  const day = days[Math.floor(draw('callWhen') * days.length)];
  const transport = defaultTransport(world, data, found.friend, numbers);
  if (!day || !transport) return null;
  return {
    friend: found.friend,
    opponent: found.opponent,
    groupId: group.id,
    day,
    numbers,
    cost: Math.round(quote(world, data, transport, found.friend, numbers).cost * data.balance.trips.plan.groupShare),
    stage: 'asked',
    asked: null,
    advice: 0,
    joins: false,
  };
}

/* -------------------------------------------------------------- telling */

const paramsOf = (ctx: SimContext, c: AllyCall): TextParams => ({
  friend: clubDef(ctx.data, c.friend).name,
  opponent: clubDef(ctx.data, c.opponent).name,
  group: ctx.world.groups[c.groupId]?.name ?? '',
  ...allyCallParams(ctx.world),
});

function say(ctx: SimContext, c: AllyCall, name: 'yes' | 'no' | 'silent' | 'helped' | 'betrayed'): void {
  if (protagonistGroupId(ctx.world) !== c.groupId) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: paramsOf(ctx, c),
    important: true,
  });
}

/** Asks the protagonist. False: there is nothing to answer. */
function ask(ctx: SimContext, c: AllyCall, what: keyof typeof ASK): boolean {
  const scope = { actors: {}, params: paramsOf(ctx, c), clubs: { friend: c.friend, opponent: c.opponent } };
  return fireChainedEvent(ctx, ASK[what], scope, 0) && ctx.world.events.pending.some((d) => d.eventId === ASK[what]);
}

/* ------------------------------------------------------------- decisions */

function npcAnswer(ctx: SimContext, c: AllyCall, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.honour.allyCall.npc;
  const leader = world.members[groupLeaderId(group) ?? ''];
  const score =
    cfg.base +
    cfg.relation * (getRivalry(world, data, world.followedClubId, c.friend).value / 100) +
    cfg.aggression * (((leader?.attributes.aggression ?? 10) - 10) / 10) +
    (group.treasury < c.cost * cfg.cashTimes ? cfg.cash : 0) +
    cfg.advice * c.advice +
    cfg.noise * (2 * lot(world.seed, world.date, lotKey('rivals', 'callAnswer')) - 1);
  const goes = score >= cfg.yes;
  if (!goes) {
    say(ctx, c, 'no');
    turnDown(ctx, c, group, 'refuse');
  } else if (!promise(ctx, c)) say(ctx, c, 'yes');
}

/** We gave our word. True when the protagonist has been asked to come along: the event tells him the rest. */
function promise(ctx: SimContext, c: AllyCall): boolean {
  const { world, data } = ctx;
  c.stage = 'promised';
  const p = getProtagonist(world);
  const level = memberLevel(data, p);
  if (p.groupId !== c.groupId || level < MEMBER_LEVELS.min || level > MEMBER_LEVELS.max || !protagonistCanBeThere(ctx, 'city')) return false;
  return ask(ctx, c, 'member');
}

/** No, or not even that: they remember, and so does everybody else. `tell`: no event has told it yet. */
function turnDown(ctx: SimContext, c: AllyCall, group: Group, how: 'refuse' | 'silent', tell = false): void {
  const { world, data } = ctx;
  const { rivalry } = data.balance.honour.allyCall;
  const refused = how === 'refuse';
  changeHonour(world, data, group, refused ? 'allyRefused' : 'allyIgnored', { clubId: c.friend });
  changeRivalry(world, data, world.followedClubId, c.friend, 'snub', refused ? rivalry.refused : rivalry.ignored);
  if (tell) say(ctx, c, 'silent');
  close(ctx);
}

function betray(ctx: SimContext, c: AllyCall, group: Group, tell = true): void {
  const { world, data } = ctx;
  changeHonour(world, data, group, 'allyBetrayed', { clubId: c.friend });
  changeRivalry(world, data, world.followedClubId, c.friend, 'snub', data.balance.honour.allyCall.rivalry.betrayed);
  if (tell) say(ctx, c, 'betrayed');
  close(ctx);
}

function helped(ctx: SimContext, c: AllyCall, group: Group): void {
  const { world, data } = ctx;
  changeHonour(world, data, group, 'allyHelped', { clubId: c.friend });
  changeRivalry(world, data, world.followedClubId, c.friend, 'solidarity', data.balance.honour.allyCall.rivalry.helped);
  say(ctx, c, 'helped');
  close(ctx);
}

/** Nothing is left open: what had not been answered is not a question any more. */
function close(ctx: SimContext): void {
  const { world } = ctx;
  state(world).call = null;
  for (const id of Object.values(ASK)) withdrawDecision(world, id);
}

/* --------------------------------------------------------------- the day */

function leave(ctx: SimContext, c: AllyCall, group: Group): void {
  const { world, data } = ctx;
  const { numbers, rivalry } = data.balance.honour.allyCall;
  moveCash(world, data, group, 'trips', -c.cost);
  changeRivalry(world, data, world.followedClubId, c.opponent, 'sided', rivalry.sided);
  const ours = Math.min(c.numbers, groupSize(group));
  const theirs = party(fanbaseNumbers(world, c.friend), numbers.friend);
  const u = lot(world.seed, world.date, lotKey('rivals', 'callEnemies'), c.opponent);
  const wanted = Math.round((ours + theirs) * (numbers.opponent.min + (numbers.opponent.max - numbers.opponent.min) * u));
  const p = getProtagonist(world);
  // Who decides for the group is there with it; the others only if they said so.
  const there = p.groupId === group.id && (c.joins || memberLevel(data, p) > MEMBER_LEVELS.max) && protagonistCanBeThere(ctx, 'city');
  c.stage = 'there';
  const res = openClash(ctx, {
    place: 'city',
    ground: 'neutral',
    opponentClubId: c.opponent,
    groupId: group.id,
    ownNumbers: ours,
    opponentNumbers: Math.max(1, Math.min(wanted, fanbaseNumbers(world, c.opponent) || wanted)),
    jointWith: { clubId: c.friend, numbers: theirs },
    protagonistPresent: there,
  });
  // Nobody to face: we were there all the same.
  if (!res.ok) helped(ctx, c, group);
}

/** The fight they called us for has been told: nobody fought it if we turned back. */
export function closeAllyCall(ctx: SimContext, clashId: string): void {
  const { world } = ctx;
  const c = world.diplomacy?.call;
  const r = world.clashes.history.find((x) => x.id === clashId);
  if (!c || c.stage !== 'there' || !r?.context.joint) return;
  const group = activeGroup(world, c.groupId);
  if (!group) close(ctx);
  else if (isFight(r.resolution)) helped(ctx, c, group);
  else betray(ctx, c, group);
}

/* --------------------------------------------------------------- entries */

/** The protagonist's answer. What is not being asked any more changes nothing. */
export function answerAllyCall(ctx: SimContext, answer: AllyAnswer): void {
  const { world, data } = ctx;
  const c = world.diplomacy?.call;
  const group = activeGroup(world, c?.groupId);
  if (!c || !group) return;
  if (c.stage === 'asked') {
    if (protagonistAnswers(world, data, group)) {
      if (answer === 'go') promise(ctx, c);
      else if (answer === 'refuse' || answer === 'silent') turnDown(ctx, c, group, answer);
    } else if (answer === 'advise' || answer === 'adviseNo') {
      // The leader sleeps on it: he answers tomorrow.
      c.advice = answer === 'advise' ? 1 : -1;
    }
  } else if (c.stage === 'promised') {
    if (answer === 'join' || answer === 'skip') c.joins = answer === 'join';
    else if (!protagonistAnswers(world, data, group)) return;
    else if (c.asked === 'day' && answer === 'stay') betray(ctx, c, group, false);
    else if (c.asked === 'day' && answer === 'leave') leave(ctx, c, group);
  }
}

export function stepAllyCall(ctx: SimContext): void {
  const { world, data } = ctx;
  const c = world.diplomacy?.call;
  if (!c) {
    if (callDays(world, data).includes(`${month(world.date)}-${dayOfMonth(world.date)}`)) openCall(ctx);
    return;
  }
  const group = activeGroup(world, c.groupId);
  if (!group) return close(ctx);
  // As long as the protagonist can answer it is his turn: when the days are over the event answers by itself.
  const decides = protagonistAnswers(world, data, group);
  // He has lost the role since: the question goes back to who leads.
  if (!decides && (c.asked === 'leader' || c.asked === 'day')) withdrawDecision(world, ASK[c.asked]);
  const waiting = c.asked !== null && world.events.pending.some((d) => d.eventId === ASK[c.asked!]);
  if (c.stage === 'asked') {
    if (waiting && world.date < c.day) return;
    // Asked and still the one who answers: he let it go. Otherwise it is up to the leader.
    if (c.asked === 'leader' && decides) turnDown(ctx, c, group, 'silent', true);
    else npcAnswer(ctx, c, group);
  }
  if (c.stage !== 'promised' || world.date < c.day) return;
  if (c.asked !== 'day') {
    c.asked = 'day';
    withdrawDecision(world, ASK.member);
    if (!decides || !ask(ctx, c, 'day')) leave(ctx, c, group);
  } else if (!waiting) {
    // Nobody is asking him any more: the others went, if it is not up to him.
    if (decides) betray(ctx, c, group);
    else leave(ctx, c, group);
  }
}

function openCall(ctx: SimContext): void {
  const { world, data } = ctx;
  const group = actingGroup(world);
  const c = group && newCall(ctx, group);
  if (!c) return;
  state(world).call = c;
  const what = protagonistAnswers(world, data, group) ? 'leader' : protagonistAdvises(world, data, group) ? 'advice' : null;
  if (what && ask(ctx, c, what)) c.asked = what;
  else npcAnswer(ctx, c, group);
}
