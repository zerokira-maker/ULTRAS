/**
 * Clash power (sez. 18.3), formula in src/data/schemas/clashesBalance.ts:
 *   power = N_eff * (0.40 Physique + 0.25 Courage + 0.20 Cohesion + 0.15 Organization) / 20
 *           * morale * terrain * surprise * items,      N_eff = n ^ 0.8
 * Pure functions, no RNG.
 *
 * Our side: the detailed members who show up (in proportion to records vs base members: a
 * share picked by aggression + courage, the rest by lot) plus base members at
 * balance power.baseAttribute.
 * Opponent: the fanbase aggregate (sim/curva) — attributes from the groups' reputation and
 * respect, the club's strength and the level of the followed curva; cohesion from their stats.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { lotKey } from '@/core/lots';
import { clamp, lot } from '@/sim/football/math';
import { getCurvaRelation } from '@/sim/curva/relations';
import { findItem, hasUse } from '@/sim/group/inventory';
import type { Group } from '@/sim/group/types';
import { isInjured } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';
import { alliesFor } from './allies';
import type { ClashAlly, ClashContext, ClashGroupChoice } from './types';

/** Attributes of one side, 1-20 scale (cohesion 0-100, morale 0-100). */
export interface SideProfile {
  numbers: number;
  physique: number;
  courage: number;
  organization: number;
  cohesion: number;
  morale: number;
}

export interface PowerModifiers {
  morale: number;
  terrain: number;
  surprise: number;
  items: number;
}

export function effectiveNumbers(data: GameData, n: number): number {
  return Math.max(0, n) ** data.balance.clashes.power.exponent;
}

export function clashPower(data: GameData, side: SideProfile, mods: PowerModifiers): number {
  const w = data.balance.clashes.power.weights;
  const quality =
    (w.physicality * side.physique + w.courage * side.courage + w.cohesion * (side.cohesion / 5) + w.organization * side.organization) /
    20;
  return effectiveNumbers(data, side.numbers) * quality * mods.morale * mods.terrain * mods.surprise * mods.items;
}

export function moraleModifier(data: GameData, morale: number): number {
  const m = data.balance.clashes.power.morale;
  return m.min + (m.max - m.min) * (clamp(morale, 0, 100) / 100);
}

/** Group size (records + base members). */
export function groupSize(group: Group): number {
  return group.memberIds.length + group.baseMembers;
}

function available(m: Member, date: string): boolean {
  return m.leftOn === null && !isInjured(m, date) && !(m.life.illUntil !== null && m.life.illUntil >= date);
}

/**
 * Detailed members of our side for a headcount: records in proportion to the group's
 * records / size. A share (power.selection.byScore) are the most aggressive + brave (ties: id),
 * the rest a pure lot over (seed, date, group, member): same day, same people, no RNG draw.
 * The protagonist is never in this list (added by the caller when present).
 */
export function pickParticipants(world: World, data: GameData, group: Group, numbers: number): Member[] {
  const size = Math.max(1, groupSize(group));
  const pool = group.memberIds
    .filter((id) => id !== world.protagonistId)
    .map((id) => world.members[id])
    .filter((m): m is Member => m !== undefined && available(m, world.date));
  const want = Math.min(pool.length, Math.round((numbers * group.memberIds.length) / size));
  const byId = (a: Member, b: Member): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  pool.sort(
    (a, b) => b.attributes.aggression + b.attributes.courage - (a.attributes.aggression + a.attributes.courage) || byId(a, b),
  );
  const top = Math.round(want * data.balance.clashes.power.selection.byScore);
  const salt = lotKey('clashes', 'participants');
  const rest = pool
    .slice(top)
    .map((m) => ({ m, u: lot(world.seed, world.date, salt, group.id, m.id) }))
    .sort((a, b) => a.u - b.u || byId(a.m, b.m))
    .slice(0, want - top)
    .map((r) => r.m);
  return [...pool.slice(0, top), ...rest];
}

/** Profile of our side: detailed participants, base members at baseAttribute for the rest. */
export function ownProfile(data: GameData, group: Group, numbers: number, people: Member[]): SideProfile {
  const base = data.balance.clashes.power.baseAttribute;
  const n = Math.max(1, numbers);
  const k = Math.min(people.length, n);
  const mean = (pick: (m: Member) => number): number => {
    if (k === 0) return base;
    let sum = 0;
    for (const m of people.slice(0, k)) sum += pick(m);
    return (sum / k) * (k / n) + base * ((n - k) / n);
  };
  return {
    numbers: n,
    physique: mean((m) => m.attributes.physique),
    courage: mean((m) => m.attributes.courage),
    organization: mean((m) => m.attributes.organization),
    cohesion: group.stats.cohesion,
    morale: k === 0 ? 50 : people.slice(0, k).reduce((a, m) => a + m.status.morale, 0) / k,
  };
}

/** Members of a fanbase (all its groups). */
export function fanbaseNumbers(world: World, clubId: string): number {
  return world.fanbases[clubId]?.aggregate.numbers ?? 0;
}

/** Mean club strength of the world (opponent attribute offset). */
function meanClubStrength(world: World): number {
  const clubs = Object.values(world.clubs);
  return clubs.length > 0 ? clubs.reduce((a, c) => a + c.strength, 0) / clubs.length : 0;
}

/** Mean physique / courage / organization of the followed curva's active records. */
export function followedCurvaLevel(world: World): { physique: number; courage: number; organization: number } | null {
  let n = 0;
  const sum = { physique: 0, courage: 0, organization: 0 };
  for (const id of world.fanbases[world.followedClubId]?.groupIds ?? []) {
    const g = world.groups[id];
    if (!g || g.dissolvedOn) continue;
    for (const mid of g.memberIds) {
      const m = world.members[mid];
      if (!m || m.leftOn !== null) continue;
      n += 1;
      sum.physique += m.attributes.physique;
      sum.courage += m.attributes.courage;
      sum.organization += m.attributes.organization;
    }
  }
  return n > 0 ? { physique: sum.physique / n, courage: sum.courage / n, organization: sum.organization / n } : null;
}

/**
 * Profile of an opponent fanbase from its groups (aggregate and detailed alike).
 * Formula and weights: clashesBalance.ts `opponent`.
 */
export function opponentProfile(world: World, data: GameData, clubId: string, numbers: number): SideProfile {
  const cfg = data.balance.clashes.opponent;
  const fb = world.fanbases[clubId];
  const rows: { size: number; score: number; cohesion: number }[] = [];
  for (const g of fb?.aggregateGroups ?? [])
    rows.push({ size: g.size, score: (g.stats.reputation + g.stats.respect) / 2, cohesion: g.stats.cohesion });
  for (const id of fb?.groupIds ?? []) {
    const g = world.groups[id];
    if (g && !g.dissolvedOn)
      rows.push({ size: groupSize(g), score: (g.stats.reputation + g.stats.respect) / 2, cohesion: g.stats.cohesion });
  }
  let w = 0;
  let score = 0;
  let cohesion = 0;
  for (const r of rows) {
    w += r.size;
    score += r.size * r.score;
    cohesion += r.size * r.cohesion;
  }
  const s = w > 0 ? score / w : 50;
  const strength = world.clubs[clubId]?.strength;
  const attr =
    cfg.attrMin +
    (cfg.attrMax - cfg.attrMin) * (s / 100) +
    (strength === undefined ? 0 : (strength - meanClubStrength(world)) * cfg.strengthWeight);
  const base = data.balance.clashes.power.baseAttribute;
  const level = followedCurvaLevel(world);
  const track = (pick: 'physique' | 'courage' | 'organization'): number =>
    clamp(attr + (level ? cfg.trackShare * (level[pick] - base) : 0), 1, 20);
  return {
    numbers: Math.max(1, numbers),
    physique: track('physique'),
    courage: track('courage'),
    organization: track('organization'),
    cohesion: w > 0 ? cohesion / w : 50,
    morale: 50,
  };
}

/** Clash items the side has with it: 1 + min(cap, perImpact * sum(impact * qty) / N_eff). */
export function itemsModifier(data: GameData, group: Group, items: Record<string, number>, numbers: number): number {
  const cfg = data.balance.clashes.power.items;
  let sum = 0;
  for (const [id, qty] of Object.entries(items)) {
    const item = findItem(group, id);
    if (!item || !hasUse(data, item.type, 'clash')) continue;
    sum += item.impact * Math.min(qty, item.quantity);
  }
  const nEff = Math.max(1, effectiveNumbers(data, numbers));
  return 1 + Math.min(cfg.cap, (cfg.perImpact * sum) / nEff);
}

export interface Reinforcements {
  numbers: number;
  /** Fanbases of other clubs. */
  allies: ClashAlly[];
  curvaGroupIds: string[];
}

/** Who can come to help (sez. 18.2): other fanbases (allies.ts) and friendly groups of the same curva. */
export function reinforcementsFor(world: World, data: GameData, context: ClashContext): Reinforcements {
  const cfg = data.balance.clashes.choices;
  const club = world.followedClubId;
  const allies = context.allies ?? alliesFor(world, data, context);
  let numbers = allies.reduce((a, x) => a + x.numbers, 0);
  const curvaGroupIds: string[] = [];
  // Far from home, for a fight of theirs: only them.
  if (context.joint) return { numbers, allies, curvaGroupIds };
  const fb = world.fanbases[club];
  for (const id of fb?.groupIds ?? []) {
    if (id === context.groupId) continue;
    const g = world.groups[id];
    const rel = getCurvaRelation(world, club, context.groupId, id)?.value ?? 0;
    if (!g || g.dissolvedOn || rel < cfg.curvaMinRelation) continue;
    curvaGroupIds.push(id);
    numbers += groupSize(g) * cfg.curvaShare;
  }
  for (const g of fb?.aggregateGroups ?? []) {
    const rel = getCurvaRelation(world, club, context.groupId, g.id)?.value ?? 0;
    if (rel < cfg.curvaMinRelation) continue;
    curvaGroupIds.push(g.id);
    numbers += g.size * cfg.curvaShare;
  }
  return { numbers: Math.round(numbers), allies, curvaGroupIds };
}

export interface SidePowers {
  own: number;
  opponent: number;
  ownProfile: SideProfile;
  opponentProfile: SideProfile;
  ownMods: PowerModifiers;
  opponentMods: PowerModifiers;
  /** Detailed members of our side (protagonist excluded). */
  participants: Member[];
}

/**
 * Powers of both sides for a group choice. `caughtOff`: a failed 'avoid' (we were not ready).
 * `protagonist` joins our side when present and not fleeing.
 */
export function sidePowers(
  world: World,
  data: GameData,
  context: ClashContext,
  choice: ClashGroupChoice,
  opts: { caughtOff?: boolean; protagonist?: Member | null } = {},
): SidePowers {
  const cfg = data.balance.clashes.power;
  const group = world.groups[context.groupId] as Group;
  let numbers = context.ownNumbers;
  if (choice === 'reinforcements' || context.joint) numbers += reinforcementsFor(world, data, context).numbers;
  const participants = pickParticipants(world, data, group, context.ownNumbers);
  const people = opts.protagonist ? [opts.protagonist, ...participants] : participants;
  const own = ownProfile(data, group, numbers, people);
  own.morale = clamp(own.morale + (context.travel?.morale ?? 0), 0, 100);
  own.cohesion = clamp(own.cohesion + (context.travel?.cohesion ?? 0), 0, 100);
  const opp = opponentProfile(world, data, context.opponentClubId, context.opponentNumbers);
  const terrain = cfg.terrain[context.ground];
  const theirTerrain = context.ground === 'home' ? cfg.terrain.away : context.ground === 'away' ? cfg.terrain.home : cfg.terrain.neutral;
  const ownMods: PowerModifiers = {
    morale: moraleModifier(data, own.morale),
    terrain,
    surprise: (choice === 'ambush' ? cfg.surprise.ambush : 1) * (opts.caughtOff ? cfg.surprise.caughtOff : 1),
    items: itemsModifier(data, group, context.items, numbers),
  };
  const oppMods: PowerModifiers = {
    morale: data.balance.clashes.opponent.morale,
    terrain: theirTerrain,
    surprise: context.ambushed ? cfg.surprise.ambush : 1,
    items: cfg.items.opponent,
  };
  return {
    own: clashPower(data, own, ownMods),
    opponent: clashPower(data, opp, oppMods),
    ownProfile: own,
    opponentProfile: opp,
    ownMods,
    opponentMods: oppMods,
    participants,
  };
}
