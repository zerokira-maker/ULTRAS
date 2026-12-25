/**
 * The closed sector (sez. 15): the whole curva stays out of the next home match. Numbers: balance
 * club.json `closure`. Who reads that it is closed: sector.ts.
 *
 *   openClosure()        a sanction (support/matchday.ts): which match, message, news
 *   settleClosure()      day start: match served, next one, who decides, the morning of the match
 *   chooseClosure()      the leader's choice (command, effect closureChoice), until the day before
 *   attendClosure()      the protagonist follows his group outside (effect closureAttend)
 *   settleClosedMatch()  after the match: what it did to the groups
 */
import { addDays, diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import { cancelStandTasks } from '@/sim/career/tasks';
import { followedGroups } from '@/sim/curva/queries';
import { withdrawDecision, fireChainedEvent } from '@/sim/events/engine';
import { clubDef } from '@/sim/football/defs';
import { lot } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { groupLeaderId } from '@/sim/group/queries';
import { fullName, getProtagonist } from '@/sim/members/people';
import { protagonistLeads } from '@/sim/rivals/ties';
import { addClubRelation } from '@/sim/support/planBase';
import { clubNews, tell, tellGroup } from './news';
import { homeSchedule } from './sector';
import { clubAffairs, tellStory } from './state';
import { shift, shiftMorale } from './stats';
import type { Closure, ClosureChoice } from './types';
import { clubGroup, type ClubError } from './who';

const LEADER_EVENT = 'club-closure-leader';
const MEMBER_EVENT = 'club-closure-member';
/** Up on the day of the match while the protagonist is outside with his group (events). */
const OUTSIDE_FLAG = 'club.outside';

const opponentOf = (ctx: SimContext, m: Match): string => clubDef(ctx.data, m.away).name;

const homeMatches = (world: World): Match[] => homeSchedule(world).filter((m) => m.result === null && m.date >= world.date);

function announce(ctx: SimContext, name: 'announced' | 'repeat', match: Match | undefined): void {
  if (match) tell(ctx, `closure.${name}`, { opponent: opponentOf(ctx, match), date: match.date }, true);
  else tell(ctx, 'closure.noMatch', {}, true);
}

/** `repeat`: closed for too many fines. A second closure adds up and hits the matches after. */
export function openClosure(ctx: SimContext, sanctionId: string, matches: number, repeat: boolean): void {
  const { world, data } = ctx;
  const affairs = clubAffairs(world, data);
  const next = homeMatches(world);
  const before = affairs.closure?.left ?? 0;
  if (affairs.closure) affairs.closure.left += matches;
  else affairs.closure = { sanctionId, matchId: next[0]?.id ?? null, left: matches, choice: null, attends: null };
  announce(ctx, repeat ? 'repeat' : 'announced', next[before]);
  clubNews(ctx, 'closed-sector');
  tellStory(world, data, { kind: 'closure' });
}

/* ------------------------------------------------------------ choosing */

/** Why the choice cannot be made now. */
export function closureBlock(world: World): ClubError | null {
  const match = matchOf(world);
  if (!match) return 'noClosure';
  return world.date >= match.date ? 'closureLate' : null;
}

function matchOf(world: World): Match | null {
  const id = world.clubAffairs?.closure?.matchId;
  return id ? (findMatch(world, id)?.match ?? null) : null;
}

/** The protagonist decides for his group. Too late or no closure: nothing happens. */
export function chooseClosure(ctx: SimContext, choice: ClosureChoice): void {
  const c = ctx.world.clubAffairs?.closure;
  if (!c || closureBlock(ctx.world)) return;
  c.choice = choice;
  c.attends = choice === 'outside' ? true : null;
  withdrawDecision(ctx.world, LEADER_EVENT);
}

export function attendClosure(world: World, attend: boolean): void {
  const c = world.clubAffairs?.closure;
  if (c?.choice === 'outside' && !closureBlock(world)) c.attends = attend;
}

/** A decision to take by the day before the match. False: nobody was asked. */
function ask(ctx: SimContext, eventId: string, match: Match): boolean {
  const { world } = ctx;
  if (world.events.pending.some((d) => d.eventId === eventId)) return true;
  const scope = { actors: {}, params: { opponent: opponentOf(ctx, match) }, clubs: { opponent: match.away } };
  if (!fireChainedEvent(ctx, eventId, scope, 0)) return false;
  const decision = world.events.pending.findLast((d) => d.eventId === eventId);
  if (decision) decision.expiresOn = addDays(match.date, -1);
  return true;
}

function decide(ctx: SimContext, c: Closure, match: Match): void {
  const { world, data } = ctx;
  const group = clubGroup(world);
  if (group && protagonistLeads(world, data, group.id)) {
    ask(ctx, LEADER_EVENT, match);
    return;
  }
  const outside = lot(world.seed, match.id, lotKey('club', 'npcClosure')) < data.balance.club.closure.npcOutside;
  c.choice = group && outside ? 'outside' : 'home';
  if (!group) return;
  if (outside && getProtagonist(world).groupId === group.id && ask(ctx, MEMBER_EVENT, match)) return;
  const leader = world.members[groupLeaderId(group) ?? ''];
  const params = { leader: leader ? fullName(leader) : '', opponent: opponentOf(ctx, match) };
  tellGroup(ctx, group.id, outside ? 'closure.leaderOutside' : 'closure.leaderHome', params);
}

/* ---------------------------------------------------------------- days */

/** The match the closure hits: a cup match drawn meanwhile can come first, until somebody has decided. */
function assign(ctx: SimContext, c: Closure): Match | null {
  const current = matchOf(ctx.world);
  if (current && c.choice !== null) return current;
  const next = homeMatches(ctx.world)[0] ?? null;
  if (next?.id === c.matchId) return next;
  withdrawDecision(ctx.world, LEADER_EVENT);
  Object.assign(c, { matchId: next?.id ?? null, choice: null, attends: null });
  if (next) announce(ctx, 'announced', next);
  return next;
}

export function settleClosure(ctx: SimContext): void {
  const { world, data } = ctx;
  delete world.flags[OUTSIDE_FLAG];
  const c = world.clubAffairs?.closure;
  if (!c) return;
  if (matchOf(world)?.result) {
    c.left -= 1;
    if (c.left <= 0) {
      clubAffairs(world, data).closure = null;
      return;
    }
    Object.assign(c, { matchId: null, choice: null, attends: null });
  }
  const match = assign(ctx, c);
  if (!match) return;
  cancelStandTasks(ctx, match.date);
  if (match.date === world.date) {
    c.choice ??= 'home';
    if (c.choice === 'outside' && c.attends) world.flags[OUTSIDE_FLAG] = 1;
  } else if (c.choice === null && diffDays(world.date, match.date) <= data.balance.club.closure.leadDays) decide(ctx, c, match);
}

/* --------------------------------------------------------------- after */

/** The match has been played without the curva. `morale`: of the result, as after any match. */
export function settleClosedMatch(ctx: SimContext, match: Match, choice: ClosureChoice, morale: number): void {
  const { world, data } = ctx;
  const cfg = data.balance.club.closure;
  const group = clubGroup(world);
  const opponent = opponentOf(ctx, match);
  const fx = cfg[choice];
  tellStory(world, data, { kind: choice === 'outside' ? 'outside' : 'stayedHome', name: opponent });
  for (const g of followedGroups(world))
    if (g.id !== group?.id) shift(g, { respect: fx.respect, cohesion: fx.cohesion });
  if (!group) return;
  shift(group, { respect: fx.respect, cohesion: fx.cohesion, heat: fx.heat });
  shiftMorale(world, group, fx.morale + morale);
  addClubRelation(world, group.id, fx.relation);
  tellGroup(ctx, group.id, `closure.after.${choice}`, { opponent });
  if (choice !== 'outside') return;
  clubNews(ctx, 'outside', { group: group.name, opponent });
  if (lot(world.seed, match.id, lotKey('club', 'incident')) >= cfg.incident.chance) return;
  shift(group, { heat: cfg.incident.heat, publicImage: cfg.incident.publicImage });
  tellGroup(ctx, group.id, 'closure.incident', { opponent }, true);
}
