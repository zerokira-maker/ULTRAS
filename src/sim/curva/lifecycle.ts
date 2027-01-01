/**
 * Births and endings in the followed curva (sez. 13, balance curva.lifecycle). Month end.
 *
 *   liveCycle(ctx)            endings first, then at most one birth
 *   mergeGroups(ctx, ...)     a group ends into another one: people, cash, legal fund and material
 *   answerMerge(ctx, accept)  the protagonist answers, as leader, a group that asks to join his
 *
 * A group that is falling and too small or too little respected ends: it joins the group it gets on
 * best with, or it is dissolved. The protagonist's own group never ends this way. If he leads the
 * chosen group he is asked first (event curva-merge-ask, state.mergeOffer); after a no, the offer
 * stays with a day already past, and at the next month end the group looks elsewhere.
 * The engine RNG is used for the people of a new group only.
 */
import { addDays, month, year } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { ROLE } from '@/data/schemas/content';
import { assignRole } from '@/sim/career/roles';
import { withCashNotice } from '@/sim/economy/cashNotice';
import { moveCash, moveLegalFund } from '@/sim/economy/ledger';
import { handOverParty } from '@/sim/economy/fundraisingMoves';
import { handOverMerch } from '@/sim/economy/merchMoves';
import { fireChainedEvent } from '@/sim/events/engine';
import { lot, clamp, round1 } from '@/sim/football/math';
import { createGroup } from '@/sim/group/create';
import { handOverItems } from '@/sim/group/inventory';
import { moveMemberToGroup, removeMemberFromGroup } from '@/sim/group/membership';
import { detailedCap, groupLeaderId, memberInfluence, protagonistGroupId } from '@/sim/group/queries';
import { newcomerIdeology } from '@/sim/group/recruitment';
import { newGroupName } from '@/sim/group/split';
import type { Group } from '@/sim/group/types';
import { finishGroup, populateGroup } from './generate';
import { announceMerger } from './news';
import { followedGroups, isNpcGroup, sizeOf } from './queries';
import { getCurvaRelation } from './relations';
import { curvaState, tellStory } from './state';

const MERGE_EVENT = 'curva-merge-ask';

/* ---------------------------------------------------------------- endings */

/** Best partner for a group that ends, null = none it gets on with. */
export function mergePartner(ctx: SimContext, group: Group, exclude: string | null): Group | null {
  const { world, data } = ctx;
  const value = (g: Group): number => getCurvaRelation(world, group.clubId, group.id, g.id)?.value ?? 0;
  return followedGroups(world)
    .filter((g) => g.id !== group.id && g.id !== exclude && value(g) >= data.balance.curva.lifecycle.merge.minRelation)
    .reduce<Group | null>((best, g) => (best && value(best) >= value(g) ? best : g), null);
}

function close(ctx: SimContext, group: Group, into?: Group, quiet = false): void {
  const { world } = ctx;
  group.dissolvedOn = world.date;
  group.baseMembers = 0;
  group.hq = null;
  for (const id of group.factionIds) delete world.factions[id];
  group.factionIds = [];
  ctx.bus.emit('group:dissolved', { groupId: group.id, ...(into && { mergedInto: into.id }), ...(quiet && { quiet: true as const }) });
}

/** What it owned goes with its people. Its banner does not: they fold it, there is one banner only. */
function handOver(ctx: SimContext, group: Group, into: Group): void {
  const { world, data } = ctx;
  moveCash(world, data, into, 'merger', -moveCash(world, data, group, 'merger', -group.treasury));
  moveLegalFund(world, data, into, 'merger', -moveLegalFund(world, data, group, 'merger', -group.legalFund));
  handOverItems(data, group, into);
  handOverMerch(group, into);
  handOverParty(group, into);
}

/** The records with more influence move up to the detailed cap, the others become base members. */
export function mergeGroups(ctx: SimContext, group: Group, into: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.curva.lifecycle.merge;
  into.baseMembers += group.baseMembers;
  const people = group.memberIds
    .flatMap((id) => (world.members[id] ? [{ id, influence: memberInfluence(data, world.members[id]) }] : []))
    .sort((a, b) => b.influence - a.influence || (a.id < b.id ? -1 : 1));
  for (const { id } of people) {
    if (into.memberIds.length < detailedCap(world, data, into)) {
      moveMemberToGroup(ctx, id, into.id, 'switched');
      assignRole(world, data, id, ROLE.cardHolder, into.id);
    } else {
      removeMemberFromGroup(ctx, id, 'switched');
      into.baseMembers += 1;
    }
  }
  handOver(ctx, group, into);
  into.stats.respect = round1(clamp(into.stats.respect + cfg.respect, 0, 100));
  into.stats.cohesion = round1(clamp(into.stats.cohesion + cfg.cohesion, 0, 100));
  close(ctx, group, into);
  tellStory(world, data, { kind: 'merged', group: group.name, other: into.name });
  const leads = groupLeaderId(into) === world.protagonistId;
  announceMerger(ctx, group, into, protagonistGroupId(world) !== into.id ? 'no' : leads ? 'leader' : 'member');
}

/** `quiet`: whoever ends it tells it. */
export function dissolve(ctx: SimContext, group: Group, quiet = false): void {
  for (const id of [...group.memberIds]) removeMemberFromGroup(ctx, id, 'dissolved');
  close(ctx, group, undefined, quiet);
}

/** Asks the protagonist, leader of `into`. false = he cannot be asked (no event, texts incomplete). */
function askToMerge(ctx: SimContext, group: Group): boolean {
  const { world, data } = ctx;
  if (!fireChainedEvent(ctx, MERGE_EVENT, { actors: {}, params: {}, groups: { other: group.id } }, 0)) return false;
  const decision = world.events.pending.findLast((d) => d.eventId === MERGE_EVENT);
  if (!decision) return false;
  decision.expiresOn = addDays(world.date, data.balance.curva.lifecycle.merge.offerDays);
  curvaState(world).mergeOffer = { groupId: group.id, dueOn: decision.expiresOn };
  return true;
}

/** `refusedBy`: our group already said no. */
function endGroup(ctx: SimContext, group: Group, refusedBy: string | null): void {
  let into = mergePartner(ctx, group, refusedBy);
  if (into && groupLeaderId(into) === ctx.world.protagonistId) {
    if (askToMerge(ctx, group)) return;
    into = mergePartner(ctx, group, into.id);
  }
  const partner = into;
  // The answer of the leader (answerMerge) is an event choice: the engine already tells the cash it moved.
  if (partner) withCashNotice(ctx, null, () => mergeGroups(ctx, group, partner));
  else dissolve(ctx, group);
}

export function answerMerge(ctx: SimContext, accept: boolean): void {
  const { world } = ctx;
  const state = curvaState(world);
  const offer = state.mergeOffer;
  if (!offer || world.date > offer.dueOn) return;
  const group = world.groups[offer.groupId];
  const ours = world.groups[protagonistGroupId(world) ?? ''];
  if (!accept || !group || group.dissolvedOn || !ours || ours.dissolvedOn || ours.id === group.id) {
    offer.dueOn = addDays(world.date, -1);
    return;
  }
  state.mergeOffer = null;
  mergeGroups(ctx, group, ours);
}

function endings(ctx: SimContext): void {
  const { world, data } = ctx;
  const { minGroups, endings: cfg } = data.balance.curva.lifecycle;
  const state = curvaState(world);
  const offer = state.mergeOffer;
  if (offer && world.date > offer.dueOn) {
    state.mergeOffer = null;
    const group = world.groups[offer.groupId];
    if (group && isNpcGroup(world, group) && followedGroups(world).length > minGroups) endGroup(ctx, group, protagonistGroupId(world));
  }
  for (const group of followedGroups(world)) {
    if (followedGroups(world).length <= minGroups) return;
    if (!isNpcGroup(world, group) || state.phases[group.id]?.kind !== 'fall') continue;
    if (sizeOf(group) >= cfg.minSize && group.stats.respect >= cfg.minRespect) continue;
    // One question at a time.
    if (state.mergeOffer) return;
    if (lot(world.seed, world.date, lotKey('curva', 'ending'), group.id) < cfg.chance) endGroup(ctx, group, null);
  }
}

/* ----------------------------------------------------------------- births */

/** A small group of young people, along the line of one of the groups already there. */
export function bornGroup(ctx: SimContext): Group {
  const { world, data, rng } = ctx;
  const cfg = data.balance.curva.lifecycle.births;
  const clubId = world.followedClubId;
  // In an empty curva: along the line of the last group that was there.
  const gone = (world.fanbases[clubId]?.groupIds ?? []).flatMap((id) => world.groups[id] ?? []);
  const near = rng.pick(followedGroups(world).length > 0 ? followedGroups(world) : gone);
  const line = { ideology: { ...near.ideology }, ideologyPosition: near.ideologyPosition };
  const group = createGroup(world, data, {
    clubId,
    name: newGroupName(world, data, rng, clubId),
    founded: year(world.date),
    foundedOn: world.date,
    colors: near.colors,
    stats: { respect: rng.int(cfg.respect.min, cfg.respect.max) },
    baseMembers: rng.int(cfg.baseMembers.min, cfg.baseMembers.max),
    ideology: line.ideology,
  });
  populateGroup(world, data, rng, group, {
    size: rng.int(cfg.members.min, cfg.members.max),
    lean: { position: line.ideologyPosition, intensity: line.ideology.intensity },
    born: { age: cfg.age, ideology: () => newcomerIdeology(ctx, line) },
  });
  finishGroup(world, data, group);
  ctx.bus.emit('group:founded', { groupId: group.id, founderId: groupLeaderId(group) ?? '', splitFrom: null });
  return group;
}

function births(ctx: SimContext): void {
  const { world, data } = ctx;
  const { births: cfg, maxGroups } = data.balance.curva.lifecycle;
  const n = followedGroups(world).length;
  const empty = n === 0;
  if (empty && (world.fanbases[world.followedClubId]?.groupIds.length ?? 0) === 0) return;
  // An empty curva does not wait for the season.
  if (n >= maxGroups || (!empty && !cfg.months.includes(month(world.date)))) return;
  const chance = cfg.chanceByGroups[Math.min(n, cfg.chanceByGroups.length - 1)] ?? 0;
  if (lot(world.seed, world.date, lotKey('curva', 'birth')) < chance) bornGroup(ctx);
}

export function liveCycle(ctx: SimContext): void {
  endings(ctx);
  births(ctx);
}
