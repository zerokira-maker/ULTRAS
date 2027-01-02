/**
 * Group cohesion (sez. 11), monthly, after the factions. Balance group.cohesion:
 *   relations = 50 + meanInternalRelation * 50 / relationScale          (all pairs, missing = 0)
 *   results   = points per game of the club's last resultsWindow league matches / 3 * 100 (50 if none)
 *   morale    = mean member morale
 *   factions  = 100 - group.factionTension
 *   ideology  = 100 - mean friction(member, group) * 100
 *   target    = sum(weight * term) / sum(weights) + meeting room of the hq (balance hq.meetingRoom)
 *               + what its honour is worth, either way (balance honour.weights.cohesion)
 *   cohesion += (target - cohesion) * inertia
 * The terms are stored in group.cohesionTerms for the UI. No RNG.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, round1 } from '@/sim/football/math';
import { allTables } from '@/sim/football/state';
import { friction } from '@/sim/ideology/math';
import { getRelation } from '@/sim/members/relations';
import { honourPull } from './honour';
import { groupMembers } from './queries';
import type { CohesionTerms, Group } from './types';

/** Points per game (0-3) of `clubId` over its last `n` played league matches; null if none. */
export function recentPointsPerGame(world: World, clubId: string, n: number): number | null {
  const table = allTables(world).find((t) => t.clubIds.includes(clubId));
  if (!table) return null;
  let points = 0;
  let played = 0;
  for (let r = table.rounds.length - 1; r >= 0 && played < n; r--) {
    for (const m of (table.rounds[r] as (typeof table.rounds)[number]).matches) {
      if (!m.result || (m.home !== clubId && m.away !== clubId)) continue;
      const own = m.home === clubId ? m.result.home : m.result.away;
      const other = m.home === clubId ? m.result.away : m.result.home;
      points += own > other ? 3 : own === other ? 1 : 0;
      played += 1;
    }
  }
  return played > 0 ? points / played : null;
}

export function cohesionTerms(world: World, data: GameData, group: Group): CohesionTerms {
  const cfg = data.balance.group.cohesion;
  const members = groupMembers(world, group);
  let relSum = 0;
  let pairs = 0;
  for (let i = 0; i < members.length; i++)
    for (let j = i + 1; j < members.length; j++) {
      relSum += getRelation(world, members[i]!.id, members[j]!.id);
      pairs += 1;
    }
  const meanRel = pairs > 0 ? relSum / pairs : 0;
  const ppg = recentPointsPerGame(world, group.clubId, cfg.resultsWindow);
  const morale = members.length > 0 ? members.reduce((s, m) => s + m.status.morale, 0) / members.length : cfg.neutral;
  const fric =
    members.length > 0
      ? members.reduce((s, m) => s + friction(data, m.ideology, group), 0) / members.length
      : 0;
  const terms = {
    relations: clamp(50 + (meanRel * 50) / cfg.relationScale, 0, 100),
    results: ppg === null ? cfg.neutral : (ppg / 3) * 100,
    morale,
    factions: 100 - group.factionTension,
    ideology: 100 - fric * 100,
  };
  const w = cfg.weights;
  const wSum = w.relations + w.results + w.morale + w.factions + w.ideology || 1;
  const meetingRoom = data.balance.hq.meetingRoom[group.hq?.level ?? 'none'];
  // Nothing at all while it is neutral.
  const honour = round1(honourPull(data, group) * data.balance.honour.weights.cohesion);
  const mean =
    (w.relations * terms.relations +
      w.results * terms.results +
      w.morale * terms.morale +
      w.factions * terms.factions +
      w.ideology * terms.ideology) /
    wSum;
  return {
    relations: round1(terms.relations),
    results: round1(terms.results),
    morale: round1(terms.morale),
    factions: round1(terms.factions),
    ideology: round1(terms.ideology),
    meetingRoom,
    ...(honour !== 0 && { honour }),
    target: round1(clamp(mean + meetingRoom + honour, 0, 100)),
  };
}

export function updateCohesion(world: World, data: GameData, group: Group): void {
  const terms = cohesionTerms(world, data, group);
  group.cohesionTerms = terms;
  const c = group.stats.cohesion;
  group.stats.cohesion = round1(clamp(c + (terms.target - c) * data.balance.group.cohesion.inertia, 0, 100));
}
