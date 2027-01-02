/**
 * A national campaign against modern football carried by a group of our curva, from the idea to the end. One a season.
 * Rules and formulas: rules.ts and src/data/schemas/movementBalance.ts. State: world.movement. Every outcome is a lot().
 *
 *   proposeMonth(ctx)            month end: the protagonist is asked, or the NPC leader takes it to the board
 *   startMovement(ctx, who...)   the protagonist wants it: alone when he leads, else the board votes now
 *   startAsked(ctx)              effect movement start: his yes to what he has been asked
 *   answerVote(ctx, vote)        effect movement vote: his ballot on the proposal of the leader
 *   push / tire                  effects movement push and wear
 *   withdraw(ctx)                we stop it ourselves
 *   stepMovement(ctx)            day start: late ballots, the weeks, the end
 *   dropMovement(ctx)            nothing is carried over the summer
 *
 * The events tell what follows from his own answers; the messages here (movementMsg) what nobody has told him: how the board
 * voted, what an NPC leader has started, how it ended. An event that is missing or cannot fire never blocks anything.
 */
import { addDays, diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams, World } from '@/core/world';
import { clubGroup } from '@/sim/club/who';
import { addClubRelation } from '@/sim/support/planBase';
import { shift, shiftMorale } from '@/sim/club/stats';
import { fanbaseNumbers } from '@/sim/clashes/power';
import { curvaVoice, inConflict } from '@/sim/curva/common';
import { followedGroups } from '@/sim/curva/queries';
import { getCurvaRelation } from '@/sim/curva/relations';
import { fireChainedEvent, withdrawDecision } from '@/sim/events/engine';
import { clamp, lot, round1 } from '@/sim/football/math';
import { allMatches } from '@/sim/football/state';
import { shiftMood } from '@/sim/group/demands';
import { activeGroup, groupLeaderId, groupRunBy, protagonistGroupId, protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { changeRelation } from '@/sim/members/relations';
import { pushNews } from '@/sim/media/news';
import { getRivalry } from '@/sim/rivals/relations';
import { isFriend } from '@/sim/rivals/ties';
import { boardLean, causeParam, causesNow, curvaWeight, endOf, joinChance, movementBlock, outcomeScore, running, type CauseNow } from './rules';
import type { Movement, MovementEnd, MovementState } from './types';

export type MovementVote = 'yes' | 'no' | 'abstain';

const MSG = 'movementMsg';
const NEWS = ['news', 'movement'].join('.');
/** Chain events of the contents that ask the protagonist. */
export const MOVEMENT_ASKS = { leader: 'mv-start-leader', propose: 'mv-start-propose', vote: 'mv-start-vote' } as const;

const state = (world: World): MovementState =>
  (world.movement ??= { campaign: null, usedSeason: null, askedSeason: null, last: null, relief: null });

/* -------------------------------------------------------------- telling */

const groupName = (world: World, m: Movement): string => world.groups[m.groupId]?.name ?? '';

function say(ctx: SimContext, m: Movement, name: string, body = 'body', params: TextParams = {}): void {
  if (protagonistGroupId(ctx.world) !== m.groupId) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.${body}`),
    params: { group: groupName(ctx.world, m), cause: causeParam(m.cause), ...params },
    important: true,
  });
}

function news(ctx: SimContext, m: Movement, name: string, important = false): void {
  pushNews(ctx, { key: `${NEWS}.${name}`, params: { group: groupName(ctx.world, m), cause: causeParam(m.cause), curves: m.joined.length }, scope: 'national', important });
}

/** Asks the protagonist. False: there is nothing to answer. */
function ask(ctx: SimContext, what: keyof typeof MOVEMENT_ASKS): boolean {
  const id = MOVEMENT_ASKS[what];
  const { world } = ctx;
  if (!fireChainedEvent(ctx, id, { actors: {}, params: {} }, 0)) return false;
  return world.events.pending.some((d) => d.eventId === id);
}

const isAsked = (world: World): boolean => world.events.pending.some((d) => Object.values<string>(MOVEMENT_ASKS).includes(d.eventId));

/* --------------------------------------------------------------- start */

const draft = (world: World, group: Group, proposerId: string, what: CauseNow, stage: 'idea' | 'vote'): Movement => ({
  ...what,
  groupId: group.id,
  proposerId,
  stage,
  since: world.date,
  dueOn: world.date,
  support: 0,
  pressure: 0,
  wear: 0,
  joined: [],
  groups: [],
});

/** What is in the draft starts today: who comes along, and everybody reads about it. */
function launch(ctx: SimContext, m: Movement): void {
  const { world, data } = ctx;
  const s = state(world);
  s.campaign = m;
  s.usedSeason = world.season;
  m.stage = 'on';
  m.since = world.date;
  m.dueOn = endOf(world, data, m.measureId);
  const cfg = data.balance.movement;
  const voice = m.proposerId === world.protagonistId ? curvaVoice(world) : null;
  const leads = voice === 'capo' || voice === 'spokesperson';
  m.groups = followedGroups(world)
    .filter((g) => g.id !== m.groupId && !inConflict(world, g.id, m.groupId))
    .filter((g) => leads || lot(world.seed, world.date, lotKey('movement', 'curva'), g.id) < cfg.curva.base + (getCurvaRelation(world, world.followedClubId, g.id, m.groupId)?.value ?? 0) / cfg.curva.scale)
    .map((g) => g.id);
  for (const clubId of others(world)) {
    if (!isFriend(getRivalry(world, data, world.followedClubId, clubId).type)) continue;
    if (lot(world.seed, world.date, lotKey('movement', 'friends'), clubId) < cfg.join.friends) m.joined.push(clubId);
  }
  m.support = supportOf(world, m);
  news(ctx, m, 'start', true);
}

/** Heads are counted, a tie passes. His own ballot is `vote`, unless it is his proposal. */
function boardDecides(ctx: SimContext, m: Movement, group: Group, vote: MovementVote): void {
  const { world, data } = ctx;
  const { noise } = data.balance.movement.vote;
  const count = { yes: 0, no: 0 };
  for (const v of boardLean(world, data, group, m.proposerId)) {
    let ballot: MovementVote = 'yes';
    if (v.id === world.protagonistId && v.id !== m.proposerId) ballot = vote;
    else ballot = v.utility + (2 * lot(world.seed, m.since, lotKey('movement', 'vote'), v.id) - 1) * noise >= 0 ? 'yes' : 'no';
    if (ballot !== 'abstain') count[ballot] += 1;
  }
  const approved = count.yes >= count.no;
  say(ctx, m, approved ? 'voteYes' : 'voteNo', 'body', count);
  if (approved) return launch(ctx, m);
  const s = state(world);
  s.campaign = null;
  s.usedSeason = world.season;
}

/** He decides alone: who was against does not forget it. */
function leaderDecides(ctx: SimContext, m: Movement, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.movement.alone;
  const board = boardLean(world, data, group, m.proposerId).filter((v) => v.id !== m.proposerId);
  const against = board.filter((v) => v.utility < 0);
  for (const v of against) changeRelation(world, m.proposerId, v.id, cfg.relation);
  if (against.length > 0) shift(group, { cohesion: (cfg.cohesion * against.length) / board.length });
  launch(ctx, m);
}

/** Checked by the caller: groupRunBy() and movementBlock(). */
export function startMovement(ctx: SimContext, group: Group, what: CauseNow): void {
  const { world, data } = ctx;
  for (const id of Object.values(MOVEMENT_ASKS)) withdrawDecision(world, id);
  const m = draft(world, group, world.protagonistId, { cause: what.cause, measureId: what.measureId }, 'idea');
  if (protagonistLeads(world, data, group.id)) leaderDecides(ctx, m, group);
  else boardDecides(ctx, m, group, 'yes');
}

/** His yes. What he was asked about holds even if it has ended while he was thinking. */
export function startAsked(ctx: SimContext): void {
  const { world, data } = ctx;
  const group = groupRunBy(world, data, 'movement');
  if (typeof group === 'string') return;
  const idea = world.movement?.campaign;
  const block = movementBlock(world, data);
  if (idea?.stage === 'idea' && (block === null || block === 'noCause' || block === 'tooLate')) startMovement(ctx, group, idea);
  else if (!idea && block === null) startMovement(ctx, group, causesNow(world, data)[0]!);
}

export function answerVote(ctx: SimContext, vote: MovementVote): void {
  const { world } = ctx;
  const m = world.movement?.campaign;
  if (m?.stage !== 'vote') return;
  const group = activeGroup(world, m.groupId);
  if (group) boardDecides(ctx, m, group, vote);
  else state(world).campaign = null;
}

/** Once a season somebody thinks of it, while there is a cause. */
export function proposeMonth(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.movement;
  const group = clubGroup(world);
  const leaderId = group && groupLeaderId(group);
  if (!group || !leaderId || world.movement?.campaign || world.movement?.askedSeason === world.season) return;
  if (movementBlock(world, data) !== null) return;
  const [what] = causesNow(world, data);
  const u = (key: 'ask' | 'npc'): number => lot(world.seed, world.date, lotKey('movement', key));
  if (groupRunBy(world, data, 'movement') === group) {
    if (u('ask') >= cfg.ask) return;
    const s = state(world);
    s.askedSeason = world.season;
    // The texts read the cause from here.
    s.campaign = draft(world, group, world.protagonistId, what!, 'idea');
    if (!ask(ctx, protagonistLeads(world, data, group.id) ? 'leader' : 'propose')) s.campaign = null;
    return;
  }
  const determination = world.members[leaderId]?.attributes.determination ?? 10;
  if (u('npc') >= (cfg.npc.chance * determination) / 10) return;
  const s = state(world);
  s.askedSeason = world.season;
  s.campaign = draft(world, group, leaderId, what!, 'vote');
  s.campaign.dueOn = addDays(world.date, cfg.npc.voteDays);
  const asked = boardLean(world, data, group, leaderId).some((v) => v.id === world.protagonistId) && ask(ctx, 'vote');
  if (!asked) return answerVote(ctx, 'abstain');
  const decision = world.events.pending.findLast((d) => d.eventId === MOVEMENT_ASKS.vote);
  if (decision) decision.expiresOn = s.campaign.dueOn;
}

/* ------------------------------------------------------------ the weeks */

const others = (world: World): string[] => Object.keys(world.clubs).filter((id) => id !== world.followedClubId && fanbaseNumbers(world, id) > 0).sort();

function supportOf(world: World, m: Movement): number {
  const all = others(world).reduce((sum, id) => sum + fanbaseNumbers(world, id), 0);
  return all > 0 ? round1((100 * m.joined.reduce((sum, id) => sum + fanbaseNumbers(world, id), 0)) / all) : 0;
}

const move = (v: number, d: number): number => round1(clamp(v + d, 0, 100));

export function push(ctx: SimContext, delta: number): void {
  const m = running(ctx.world);
  if (m) m.pressure = move(m.pressure, delta);
}

export function tire(ctx: SimContext, delta: number): void {
  const m = running(ctx.world);
  if (m) m.wear = move(m.wear, delta);
}

function week(ctx: SimContext, m: Movement, group: Group, n: number): void {
  const { world, data } = ctx;
  const cfg = data.balance.movement;
  const before = m.support;
  const odds = (id: string): number => joinChance(world, data, m, group, id);
  const now = others(world).filter((id) => !m.joined.includes(id) && lot(world.seed, m.since, lotKey('movement', 'join'), id, n) < odds(id));
  m.joined.push(...now);
  m.support = supportOf(world, m);
  if (cfg.join.news.some((from) => before < from && m.support >= from)) news(ctx, m, 'wave');

  push(ctx, (cfg.pressure.base + (cfg.pressure.support * m.support) / 100) * curvaWeight(world, data, m));

  const since = addDays(world.date, -7);
  const home = [...allMatches(world)].filter(({ match: x }) => x.home === world.followedClubId && !x.neutral && x.result && x.date >= since && x.date < world.date).length;
  tire(ctx, cfg.wear.base + cfg.wear.spread * lot(world.seed, m.since, lotKey('movement', 'wear'), n) + cfg.wear.match * home);
  if (m.wear >= cfg.wear.tiredFrom) shift(group, { cohesion: cfg.wear.tired });
  addClubRelation(world, group.id, cfg.club);
  if (n % 4 === 0) {
    const against = new Set(boardLean(world, data, group, m.proposerId).filter((v) => v.utility < 0).map((v) => v.id));
    for (const id of group.factionIds) {
      const f = world.factions[id];
      if (f && against.has(f.leaderId)) shiftMood(f, cfg.mood);
    }
  }
}

/* -------------------------------------------------------------- the end */

/** Nobody is left to fight for: what remains of the measure gets shorter. */
function cutMeasure(ctx: SimContext, measureId: string | null, outcome: 'won' | 'partial'): boolean {
  const { world, data } = ctx;
  const measure = world.politics.measures.find((x) => x.id === measureId);
  if (!measure) return false;
  const from = measure.from > world.date ? measure.from : world.date;
  measure.until = addDays(from, Math.floor(Math.max(0, diffDays(from, measure.until)) * data.balance.movement.relief.measure[outcome]));
  return true;
}

function finish(ctx: SimContext, m: Movement, group: Group, end: MovementEnd): void {
  const { world, data } = ctx;
  const s = state(world);
  s.campaign = null;
  s.last = { cause: m.cause, outcome: end, on: world.date };
  const { morale, club, ...stats } = data.balance.movement.effects[end];
  shift(group, stats);
  shiftMorale(world, group, morale);
  addClubRelation(world, group.id, club);
  if (end === 'withdrawn') return;
  let body = 'body';
  if (end === 'won' || end === 'partial') {
    const cut = cutMeasure(ctx, m.measureId, end);
    s.relief = { cause: m.cause, outcome: end, until: addDays(world.date, data.balance.movement.relief.days) };
    body = cut ? 'measure' : m.measureId !== null ? 'next' : m.cause;
  }
  say(ctx, m, `end.${end}`, body);
  news(ctx, m, end, true);
}

/** `tell`: no event has told it. */
export function withdraw(ctx: SimContext, tell = false): void {
  const m = running(ctx.world);
  const group = m && activeGroup(ctx.world, m.groupId);
  if (!m || !group) return;
  finish(ctx, m, group, 'withdrawn');
  if (tell) say(ctx, m, 'withdrawn');
}

export function dropMovement(ctx: SimContext): void {
  const { world } = ctx;
  if (!world.movement?.campaign) return;
  world.movement.campaign = null;
  for (const id of Object.values(MOVEMENT_ASKS)) withdrawDecision(world, id);
}

export function stepMovement(ctx: SimContext): void {
  const { world, data } = ctx;
  const m = world.movement?.campaign;
  if (!m) return;
  const group = activeGroup(world, m.groupId);
  // Dissolved, or not the group of the protagonist any more: here we follow only that one.
  if (!group || clubGroup(world)?.id !== m.groupId) return dropMovement(ctx);
  if (m.stage === 'idea') {
    if (!isAsked(world)) state(world).campaign = null;
  } else if (m.stage === 'vote') {
    if (world.date <= m.dueOn && isAsked(world)) return;
    withdrawDecision(world, MOVEMENT_ASKS.vote);
    answerVote(ctx, 'abstain');
  } else {
    const days = diffDays(m.since, world.date);
    if (days > 0 && days % 7 === 0) week(ctx, m, group, days / 7);
    if (world.date < m.dueOn) return;
    const cfg = data.balance.movement.outcome;
    const score = outcomeScore(data, m, group) + cfg.noise * (2 * lot(world.seed, m.since, lotKey('movement', 'outcome')) - 1);
    finish(ctx, m, group, score >= cfg.won ? 'won' : score >= cfg.partial ? 'partial' : score >= cfg.compromise ? 'compromise' : 'failed');
  }
}
