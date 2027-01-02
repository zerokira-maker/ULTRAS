/**
 * What is done for the members with a DASPO, and what comes of doing nothing (M11). Rules: banned.ts, numbers:
 * src/data/schemas/bannedBalance.ts. The only writer of Group.banned. Every chance is a lot; the engine RNG only picks a wording.
 *
 *   noteBan(ctx, memberId)                  bus 'law:daspo': from here on the group answers for him
 *   makeGesture(ctx, group, kind, id, o)    done, with what it costs and brings. id null = for all of them
 *   visitOnHisOwn(ctx, group, id)           the protagonist goes by himself
 *   proposeGesture(ctx, role, kind, id)     who is in charge answers at once; true = done
 *   showBanners(ctx)                        day end: the banner comes out at the home match it was waiting for
 *   bannedMonth(ctx)                        month end: NPC leaders, then the forgotten
 *
 * The events tell what follows from their own choices; the messages (bannedMsg) what others do for the protagonist, a no,
 * the banner in the stand, and that somebody has been left alone when it was up to him.
 */
import { diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { personParams, resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import { BANNED_GESTURES, type BannedGesture } from '@/data/schemas/bannedBalance';
import { askChance, ownerOf } from '@/sim/career/powers';
import { sectorClosed } from '@/sim/club/sector';
import { shift } from '@/sim/club/stats';
import { moveCash } from '@/sim/economy/ledger';
import { movePurse } from '@/sim/economy/purse';
import { peopleNamed, todaysMatch } from '@/sim/events/context';
import { clamp, lot, round1 } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { changeHonour } from '@/sim/group/honour';
import { activeGroup, activeGroups, groupLeaderId, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { practice } from '@/sim/members/growth';
import { fullName } from '@/sim/members/people';
import { changeRelation, getRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { addClubRelation } from '@/sim/support/planBase';
import {
  bannedOf,
  bannedRole,
  daysAlone,
  gestureCost,
  gestureRests,
  protagonistDecides,
  treatmentOf,
  type BannedRole,
  type BannedState,
} from './banned';
import { pickWeighted } from './chance';

const MSG = 'bannedMsg';

const stateOf = (ctx: SimContext, group: Group): BannedState =>
  (group.banned ??= { since: ctx.world.date, all: {}, people: {}, recent: [] });

/* -------------------------------------------------------------- telling */

/** ownX: done for the protagonist. banner: seen in the stand. forgotten: it was up to him. refused: {boss} said no. */
export const BANNED_MESSAGES = ['ownCollection', 'ownVisit', 'ownJob', 'ownBanner', 'banner', 'refused', 'forgotten'] as const;
type BannedMessage = (typeof BANNED_MESSAGES)[number];

/** Only to who is in the group, or frequents it. */
function say(ctx: SimContext, group: Group, name: BannedMessage, { boss, params, important = false }: { boss?: Member | undefined; params?: TextParams; important?: boolean } = {}): void {
  if (protagonistGroupId(ctx.world) !== group.id) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: { group: group.name, ...(boss && personParams('boss', fullName(boss), boss.gender)), ...params },
    people: boss ? peopleNamed(ctx.world, { actors: { boss: boss.id }, params: {} }) : [],
    important,
  });
}

/* ------------------------------------------------------------- gestures */

/** To each of them: what a gesture is worth, times `scale`. byId: who he knows he owes it to. */
function bestow(ctx: SimContext, people: readonly Member[], kind: BannedGesture, byId: string | null, scale = 1): void {
  const { world, data } = ctx;
  const { gestures, caps } = data.balance.banned;
  const g = gestures[kind];
  for (const m of people) {
    m.status.morale = round1(clamp(m.status.morale + g.morale * scale, 0, 100));
    // Who is beyond the cap already loses nothing.
    m.status.attachment = round1(Math.max(m.status.attachment, Math.min(caps.attachment, m.status.attachment + g.attachment * scale)));
    if (m.attributes.loyalty < caps.loyalty) practice(data, m, 'loyalty', g.loyalty * scale);
    if (byId && byId !== m.id && world.members[byId]) changeRelation(world, byId, m.id, g.relation);
  }
}

/** To the group: the more it has just done, the less the next one counts. */
function credit(ctx: SimContext, group: Group, kind: BannedGesture, club: boolean): void {
  const { world, data } = ctx;
  const { gestures, returns } = data.balance.banned;
  const g = gestures[kind];
  const state = stateOf(ctx, group);
  state.recent = state.recent.filter((d) => diffDays(d, world.date) < returns.days);
  const worth = returns.factor ** state.recent.length;
  state.recent.push(world.date);
  shift(group, { cohesion: g.cohesion * worth, heat: g.heat });
  if (worth >= returns.honourFrom) changeHonour(world, data, group, 'bannedHelped', { scale: worth });
  if (club && g.club !== 0) addClubRelation(world, group.id, g.club);
}

export function noteBan(ctx: SimContext, memberId: string): void {
  const group = activeGroup(ctx.world, ctx.world.members[memberId]?.groupId);
  if (group) stateOf(ctx, group);
}

export interface GestureOptions {
  /** Who they owe it to; default the leader. */
  byId?: string;
  /** false: who calls has counted already what the club thinks of it (the choices of the events do). */
  club?: boolean;
}

/** Nothing when he, or everybody, is allowed in again. The caller has checked gestureBlock(), or an event has decided. */
export function makeGesture(ctx: SimContext, group: Group, kind: BannedGesture, memberId: string | null, { byId, club = true }: GestureOptions = {}): void {
  const { world, data } = ctx;
  const people = bannedOf(world, group).filter((m) => memberId === null || m.id === memberId);
  if (people.length === 0) return;
  const state = stateOf(ctx, group);
  if (kind === 'banner') {
    state.banner ??= { decidedOn: world.date, club };
    return;
  }
  const cost = gestureCost(data, kind, memberId === null ? people.length : null);
  const paid = -moveCash(world, data, group, 'banned', -cost);
  // What was collected for the protagonist ends up in his pocket.
  if (kind === 'collection' && people.some((m) => m.id === world.protagonistId)) movePurse(world, data, 'eventsIn', round1(paid / people.length));
  const worth = kind === 'collection' && cost > 0 ? Math.max(data.balance.banned.collectionLeast, paid / cost) : 1;
  if (memberId === null) state.all[kind] = world.date;
  else (state.people[memberId] ??= {})[kind] = world.date;
  bestow(ctx, people, kind, byId ?? groupLeaderId(group), worth);
  credit(ctx, group, kind, club);
}

/** He has been seen by one of the group all the same: it counts for how he is treated, not for what the group earns. */
export function visitOnHisOwn(ctx: SimContext, group: Group, memberId: string): void {
  const { world, data } = ctx;
  const m = world.members[memberId];
  if (!m) return;
  const { cost, share } = data.balance.banned.own;
  const state = stateOf(ctx, group);
  movePurse(world, data, 'eventsOut', -cost);
  (state.people[memberId] ??= {}).visit = world.date;
  state.ownVisitOn = world.date;
  bestow(ctx, [m], 'visit', world.protagonistId, share);
}

export function proposeGesture(ctx: SimContext, { group }: BannedRole, kind: BannedGesture, memberId: string | null): boolean {
  const { world, data } = ctx;
  const power = data.balance.powers.areas.banned;
  const luck = lot(world.seed, world.date, lotKey('law', 'bannedAsk'), group.id, kind, memberId ?? '');
  if (luck < askChance(world, data, power)) {
    makeGesture(ctx, group, kind, memberId);
    return true;
  }
  stateOf(ctx, group).refusedOn = world.date;
  say(ctx, group, 'refused', { boss: world.members[ownerOf(world, power)?.id ?? ''] });
  return false;
}

/* ------------------------------------------------------------ the match */

/** After a home match of the followed club: with the sector closed the banner waits for the next one. */
export function showBanners(ctx: SimContext): void {
  const { world } = ctx;
  const waiting = activeGroups(world).filter((g) => g.banned?.banner && g.clubId === world.followedClubId);
  if (waiting.length === 0) return;
  const today = todaysMatch(world, ctx.data);
  if (!today?.home || !today.played || findMatch(world, today.matchId)?.match.neutral || sectorClosed(world, { id: today.matchId })) return;
  for (const group of waiting) {
    const state = stateOf(ctx, group);
    const club = state.banner?.club ?? true;
    state.banner = null;
    const people = bannedOf(world, group);
    if (people.length === 0) continue;
    state.all.banner = world.date;
    bestow(ctx, people, 'banner', groupLeaderId(group));
    credit(ctx, group, 'banner', club);
    say(ctx, group, people.some((m) => m.id === world.protagonistId) ? 'ownBanner' : 'banner');
  }
}

/* ------------------------------------------------------------ the month */

/** What the leader does by himself, when it is not up to the protagonist: one gesture at most. */
function leaderGesture(ctx: SimContext, group: Group, people: readonly Member[]): void {
  const { world, data } = ctx;
  const cfg = data.balance.banned.npc;
  const leader = world.members[groupLeaderId(group) ?? ''];
  if (!leader || leader.id === world.protagonistId || protagonistDecides(world, data, group)) return;
  const draw = (key: 'bannedNpc' | 'bannedKind'): number => lot(world.seed, world.date, lotKey('law', key), group.id);
  const care = ((leader.attributes.loyalty + leader.hidden.reliability) / 2 - 10) / 10;
  if (draw('bannedNpc') >= cfg.base + cfg.care * care) return;
  const wait = (m: Member): number =>
    (1 + daysAlone(world, group, m)) * (1 + cfg.favour * (m.status.respect / 100 + getRelation(world, leader.id, m.id) / 100));
  const others = people.filter((m) => m.id !== leader.id).map((m) => ({ m, wait: wait(m) }));
  const first = others.sort((a, b) => b.wait - a.wait || (a.m.id < b.m.id ? -1 : 1))[0]?.m;
  if (!first) return;
  const kinds = BANNED_GESTURES.filter((kind) => {
    const rests = kind === 'banner' ? !!group.banned?.banner || gestureRests(world, data, group, kind, null) : gestureRests(world, data, group, kind, first);
    return !rests && group.treasury >= gestureCost(data, kind, null) * cfg.cashTimes;
  });
  const kind = pickWeighted(kinds, (k) => cfg.weights[k], draw('bannedKind'));
  if (!kind) return;
  makeGesture(ctx, group, kind, kind === 'banner' ? null : first.id);
  if (first.id !== world.protagonistId || kind === 'banner') return;
  const name = { collection: 'ownCollection', visit: 'ownVisit', job: 'ownJob' } as const;
  say(ctx, group, name[kind], { boss: leader, important: true });
}

function forgottenMonth(ctx: SimContext, group: Group, people: readonly Member[]): void {
  const { world, data } = ctx;
  const cfg = data.balance.banned.forgotten;
  const alone = people.filter((m) => treatmentOf(world, data, group, m) === 'forgotten');
  if (alone.length === 0) return;
  const leaderId = groupLeaderId(group);
  for (const m of alone) {
    m.status.morale = round1(clamp(m.status.morale + cfg.morale, 0, 100));
    // What he makes of it is up to him.
    if (m.id === world.protagonistId) continue;
    m.status.attachment = round1(clamp(m.status.attachment + cfg.attachment, 0, 100));
    if (leaderId) changeRelation(world, leaderId, m.id, cfg.leader);
  }
  const state = stateOf(ctx, group);
  if (state.forgottenOn && diffDays(state.forgottenOn, world.date) < cfg.honourEvery) return;
  state.forgottenOn = world.date;
  changeHonour(world, data, group, 'bannedForgotten');
  const role = bannedRole(world, data);
  if (typeof role !== 'string' && role.group.id === group.id && role.mode !== 'own') say(ctx, group, 'forgotten', { params: { forgotten: alone.length } });
}

/** A group with nobody banned is not touched. */
export function bannedMonth(ctx: SimContext): void {
  for (const group of activeGroups(ctx.world)) {
    const people = bannedOf(ctx.world, group);
    if (people.length === 0) {
      if (group.banned && Object.keys(group.banned.people).length > 0) group.banned.people = {};
      continue;
    }
    const state = stateOf(ctx, group);
    const here = new Set(people.map((m) => m.id));
    state.people = Object.fromEntries(Object.entries(state.people).filter(([id]) => here.has(id)));
    leaderGesture(ctx, group, people);
    forgottenMonth(ctx, group, people);
  }
}
