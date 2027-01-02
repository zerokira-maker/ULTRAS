/**
 * Splits and foundations (sez. 9.2 "via alternativa", 11, 13). Balance group.split.
 *
 * checkSplit (monthly, after factions and cohesion): the strongest faction that
 * does not contain the leader splits when strength >= minFactionStrength,
 * cohesion <= maxCohesion, tension >= minTension, size >= minGroupSize, no split
 * in cooldownDays, with p = baseChance * (1 + (maxCohesion - cohesion) / maxCohesion).
 *   - protagonist leads the faction: no split yet; SplitOffer(asLeader) -> if he
 *     accepts (answerSplitOffer) the split happens with him as group-leader;
 *   - protagonist is a faction member: the split happens, he gets a SplitOffer to follow;
 *   - otherwise: the split happens.
 * executeSplit: followers = faction members with
 *   rel(m, factionLeader) + followMargin >= rel(m, groupLeader); new group via createGroup
 *   (respect/reputation = parent * respectShare), faction leader -> group-leader,
 *   usually a lasting rivalry (curva.relations.afterSplit). Emits 'group:split'.
 * announcedSplit (event effect 'split'): a member walks out with followerShare of the
 *   group (his faction first, then the closest to him), with or without the protagonist.
 * foundGroup: generic foundation (protagonist after an expulsion, events) with a
 *   founder as leader and a list of followers.
 * newGroupName: placeholder name from groups.json namePatterns (Sonnet may refine).
 */
import { addDays, diffDays, year } from '@/core/date';
import type { CommandResult } from '@/core/commands';
import { pushMessage } from '@/core/inbox';
import type { Rng } from '@/core/rng';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { assignRole } from '@/sim/career/roles';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { setSplitRivalry } from '@/sim/curva/relations';
import { clubDef } from '@/sim/football/defs';
import { deriveGroupIdeology } from '@/sim/ideology/group';
import { getProtagonist } from '@/sim/members/people';
import { getRelation } from '@/sim/members/relations';
import { createGroup } from './create';
import { honourOf, inheritHonour } from './honour';
import { moveMemberToGroup } from './membership';
import { groupLeaderId } from './queries';
import type { Faction, Group } from './types';

export function newGroupName(world: World, data: GameData, rng: Rng, clubId: string): string {
  const city = clubDef(data, clubId).city;
  const used = new Set(Object.values(world.groups).map((g) => g.name));
  const patterns = data.world.groups.namePatterns;
  for (let i = 0; i < patterns.length; i++) {
    const name = (rng.pick(patterns) as string).replace('{city}', city);
    if (!used.has(name)) return name;
  }
  const base = (rng.pick(patterns) as string).replace('{city}', city);
  for (let i = 2; ; i++) if (!used.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** Strongest faction without the leader, if the split conditions hold (no RNG). */
export function splitCandidate(world: World, data: GameData, group: Group): Faction | null {
  const cfg = data.balance.group.split;
  if (group.memberIds.length < cfg.minGroupSize) return null;
  if (group.stats.cohesion > cfg.maxCohesion || group.factionTension < cfg.minTension) return null;
  if (group.lastSplitOn && diffDays(group.lastSplitOn, world.date) < cfg.cooldownDays) return null;
  const leader = groupLeaderId(group);
  for (const id of group.factionIds) {
    const f = world.factions[id];
    if (!f || (leader && f.memberIds.includes(leader))) continue;
    return f.strength >= cfg.minFactionStrength ? f : null;
  }
  return null;
}

export interface FoundGroupOptions {
  name?: string;
  splitFrom?: string | null;
  /** Shares of the parent's stats (splits). */
  parent?: Group;
}

/** Creates a group led by `founderId` and moves the followers into it. */
export function foundGroup(
  ctx: SimContext,
  founderId: string,
  followerIds: readonly string[],
  opts: FoundGroupOptions = {},
): Group {
  const { world, data } = ctx;
  const founder = world.members[founderId];
  if (!founder) throw new Error(`Unknown founder ${founderId}`);
  const parent = opts.parent;
  const share = data.balance.group.split.respectShare;
  const club = clubDef(data, world.followedClubId);
  const group = createGroup(world, data, {
    clubId: parent?.clubId ?? world.followedClubId,
    name: opts.name ?? newGroupName(world, data, ctx.rng, parent?.clubId ?? world.followedClubId),
    founded: year(world.date),
    foundedOn: world.date,
    colors: parent ? parent.colors : [club.colors[0], club.colors[1]],
    stats: parent
      ? {
          respect: Math.round(parent.stats.respect * share),
          reputation: Math.round(parent.stats.reputation * share),
          publicImage: parent.stats.publicImage,
          heat: parent.stats.heat,
        }
      : {},
    ideology: founder.ideology,
    splitFrom: opts.splitFrom ?? null,
  });
  for (const id of [founderId, ...followerIds.filter((x) => x !== founderId)]) {
    if (!world.members[id]) continue;
    if (world.members[id]?.groupId) moveMemberToGroup(ctx, id, group.id, 'split');
    else {
      const m = world.members[id];
      if (m) {
        m.groupId = group.id;
        m.joinedOn = world.date;
        m.leftOn = null;
        group.memberIds.push(id);
      }
    }
  }
  if (founderId === world.protagonistId) {
    const p = getProtagonist(world);
    p.career.affiliatedGroupId = group.id;
    for (const spell of p.career.roleHistory) if (spell.to === null) spell.to = world.date;
    p.roles = [];
    grantProtagonistRole(ctx, ROLE.groupLeader, 'event');
  } else assignRole(world, data, founderId, ROLE.groupLeader, group.id);
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (m && id !== founderId && m.roles.length === 0) assignRole(world, data, id, ROLE.cardHolder, group.id);
  }
  if (parent) inheritHonour(world, data, group, honourOf(data, parent));
  deriveGroupIdeology(world, data, group, { resetHistory: true });
  ctx.bus.emit('group:founded', { groupId: group.id, founderId, splitFrom: group.splitFrom });
  return group;
}

/** Splits `faction` off `group`. `leaderId` overrides the faction leader (protagonist accepting). */
export function executeSplit(
  ctx: SimContext,
  group: Group,
  faction: Faction,
  leaderId = faction.leaderId,
): Group {
  const { world, data } = ctx;
  const cfg = data.balance.group.split;
  const oldLeader = groupLeaderId(group);
  const followers = faction.memberIds.filter((id) => {
    if (id === leaderId) return true;
    if (id === world.protagonistId) return false;
    const toNew = getRelation(world, id, leaderId) + cfg.followMargin;
    return !oldLeader || toNew >= getRelation(world, id, oldLeader);
  });
  const fresh = breakAway(ctx, group, leaderId, followers, faction.id);
  delete world.factions[faction.id];
  group.factionIds = group.factionIds.filter((id) => id !== faction.id);
  return fresh;
}

/** Founds the new group of a split out of `group`. */
function breakAway(
  ctx: SimContext,
  group: Group,
  leaderId: string,
  followers: readonly string[],
  factionId: string | null,
): Group {
  const { world, data, rng } = ctx;
  const fresh = foundGroup(ctx, leaderId, followers, { splitFrom: group.id, parent: group });
  setSplitRivalry(world, data, rng, group.clubId, group.id, fresh.id);
  group.lastSplitOn = world.date;
  fresh.lastSplitOn = world.date;
  ctx.bus.emit('group:split', { fromGroupId: group.id, toGroupId: fresh.id, factionId });
  return fresh;
}

/** Who walks out with `founderId`: his faction first, then those closest to him. */
function walkOutFollowers(
  ctx: SimContext,
  group: Group,
  founderId: string,
  staying: readonly string[],
): string[] {
  const { world, data, rng } = ctx;
  const { followerShare } = data.balance.group.split;
  const leader = groupLeaderId(group);
  const factionId = world.members[founderId]?.factionId;
  const faction = factionId ? world.factions[factionId] : undefined;
  const allies = new Set(faction && !(leader && faction.memberIds.includes(leader)) ? faction.memberIds : []);
  const share = followerShare.min + rng.float() * (followerShare.max - followerShare.min);
  const size = Math.max(1, Math.round(group.memberIds.length * share));
  const excluded = new Set([founderId, leader, world.protagonistId, ...staying]);
  return group.memberIds
    .filter((id) => !excluded.has(id))
    .map((id) => ({
      id,
      ally: allies.has(id) ? 1 : 0,
      pull: getRelation(world, id, founderId) - (leader ? getRelation(world, id, leader) : 0),
      tie: rng.float(),
    }))
    .sort((a, b) => b.ally - a.ally || b.pull - a.pull || a.tie - b.tie)
    .slice(0, size - 1)
    .map((x) => x.id);
}

/** The protagonist leaves his group for the one born from the split, as a card-holder. */
function followSplit(ctx: SimContext, to: Group): void {
  const p = getProtagonist(ctx.world);
  for (const spell of p.career.roleHistory) if (spell.to === null) spell.to = ctx.world.date;
  moveMemberToGroup(ctx, p.id, to.id, 'split');
  p.career.affiliatedGroupId = to.id;
  p.career.splitOffer = null;
  p.roles = [];
  grantProtagonistRole(ctx, ROLE.cardHolder, 'event');
}

/**
 * The split an event announced (effect 'split'). Returns null if it can no longer happen:
 * the founder or the protagonist is not in the same group any more.
 */
export function announcedSplit(
  ctx: SimContext,
  founderId: string,
  opts: { join: boolean; staying: readonly string[] },
): Group | null {
  const { world } = ctx;
  const groupId = getProtagonist(world).groupId;
  const group = groupId ? world.groups[groupId] : undefined;
  if (!group || group.dissolvedOn || world.members[founderId]?.groupId !== group.id) return null;
  const followers = walkOutFollowers(ctx, group, founderId, opts.staying);
  const fresh = breakAway(ctx, group, founderId, followers, null);
  if (opts.join) followSplit(ctx, fresh);
  return fresh;
}

function offerSplit(
  ctx: SimContext,
  group: Group,
  faction: Faction,
  toGroupId: string | null,
  asLeader: boolean,
): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const to = toGroupId ? world.groups[toGroupId] : undefined;
  const msg = pushMessage(ctx, {
    kind: 'info',
    titleKey: 'inbox.group.splitOffer.title',
    bodyKey: asLeader ? 'inbox.group.splitOffer.bodyLeader' : 'inbox.group.splitOffer.body',
    params: { group: group.name, newGroup: to?.name ?? '' },
    important: true,
  });
  p.career.splitOffer = {
    fromGroupId: group.id,
    toGroupId,
    factionId: faction.id,
    asLeader,
    expiresOn: addDays(world.date, data.balance.group.split.offerExpiryDays),
    messageId: msg.id,
  };
}

/** Monthly split check of one group (see header). */
export function checkSplit(ctx: SimContext, group: Group): Group | null {
  const { world, data, rng } = ctx;
  const cfg = data.balance.group.split;
  const faction = splitCandidate(world, data, group);
  if (!faction) return null;
  const p = getProtagonist(world);
  if (p.career.splitOffer) return null;
  const pChance =
    cfg.baseChance *
    (1 + Math.max(0, -(faction.mood ?? 0)) * data.balance.group.demands.splitWeight) *
    (1 + (cfg.maxCohesion - group.stats.cohesion) / Math.max(1, cfg.maxCohesion));
  if (!rng.chance(pChance)) return null;
  if (faction.leaderId === p.id) {
    offerSplit(ctx, group, faction, null, true);
    group.lastSplitOn = world.date; // the offer itself uses the cooldown
    return null;
  }
  const fresh = executeSplit(ctx, group, faction);
  if (faction.memberIds.includes(p.id)) offerSplit(ctx, group, faction, fresh.id, false);
  return fresh;
}

/** Expired offers count as declined. */
export function expireSplitOffer(ctx: SimContext): void {
  const p = getProtagonist(ctx.world);
  if (p.career.splitOffer && p.career.splitOffer.expiresOn < ctx.world.date) p.career.splitOffer = null;
}

/** Command answerSplitOffer. Errors: error.group.noSplitOffer. */
export function answerSplitOffer(ctx: SimContext, accept: boolean): CommandResult {
  const { world } = ctx;
  const p = getProtagonist(world);
  const offer = p.career.splitOffer;
  if (!offer) return { ok: false, errorKey: 'error.group.noSplitOffer' };
  p.career.splitOffer = null;
  if (!accept) return { ok: true };
  const from = world.groups[offer.fromGroupId];
  if (!from) return { ok: false, errorKey: 'error.group.unknown' };
  if (offer.asLeader) {
    const faction = world.factions[offer.factionId];
    if (!faction) return { ok: false, errorKey: 'error.group.noSplitOffer' };
    executeSplit(ctx, from, faction, p.id);
    return { ok: true };
  }
  const to = offer.toGroupId ? world.groups[offer.toGroupId] : undefined;
  if (!to || to.dissolvedOn) return { ok: false, errorKey: 'error.group.unknown' };
  followSplit(ctx, to);
  return { ok: true };
}
