/**
 * Votes (sez. 9.2, 11, 14.1). Who decides a role: voteBodyFor() from balance
 * career.votes.bodyByLevel ('supervisor' single decider, 'board' direttivo,
 * 'assembly' all members) or 'curva' for roles with scope 'curva' (leaders of the
 * curva's groups). NPC voters choose by (balance career.votes):
 *
 *   u(voter, c) = score    * candidacyScore(c, role, decider = voter) / 100
 *               + relation * rel(voter, c) / 100
 *               + faction  * (+1 same faction | -1 c in another faction | 0)
 *               - ideology * personalFriction(voter, c)        (distance & intensity only)
 *               + trust    * trust earned with the tasks (protagonist only)
 *               + U(-noise, noise)
 *   several candidates: ballot for argmax u (ties: candidate order)
 *   one candidate:      yes if u >= singleCandidateBar, else no
 *
 * Ballot weights: 1, leader leaderWeight, historic figures historicWeight;
 * curva body: group respect / 10. Candidates do not vote. The protagonist votes
 * only through VoteRequest.protagonistChoice (abstains otherwise) — Sonnet's UI
 * can ask him before calling runVote.
 * Result: several candidates -> plurality; one candidate -> yes >= majority * cast.
 * RNG: one float per (voter, candidate), voters then candidates in order.
 */
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { personalFriction } from '@/sim/ideology/math';
import { boardMemberIds, groupLeaderId, groupMembers, supervisorFor } from '@/sim/group/queries';
import { followedCurvaGroupIds } from '@/sim/curva/queries';
import { getRelation } from '@/sim/members/relations';
import { candidacyScore } from './promotion';
import { memberLevel, roleDef } from './roles';
import { trustTerm } from './trust';
import type { VoteReason } from './types';

export type VoteBody = 'supervisor' | 'board' | 'assembly' | 'curva';

export interface Voter {
  id: string;
  weight: number;
}

export interface Ballot {
  voterId: string;
  /** null = no (single candidate) or abstention. */
  candidateId: string | null;
  weight: number;
}

export interface VoteRequest {
  groupId: string;
  roleId: string;
  candidates: string[];
  /** Default voteBodyFor(roleId). */
  body?: VoteBody;
  /** The protagonist's ballot when he is a voter (candidate id or null = no/abstain). Omitted = abstains. */
  protagonistChoice?: string | null;
  /** candidateId -> added to what every voter thinks of him (motion.ts). */
  bias?: Record<string, number>;
}

export interface VoteResult {
  body: VoteBody;
  roleId: string;
  candidates: string[];
  ballots: Ballot[];
  /** candidateId -> weight received. */
  tally: Record<string, number>;
  /** Weight of "no" ballots (single candidate). */
  no: number;
  winnerId: string | null;
}

export function voteBodyFor(data: GameData, roleId: string): VoteBody {
  const def = roleDef(data, roleId);
  if (def.scope === 'curva') return 'curva';
  return data.balance.career.votes.bodyByLevel[def.level] ?? 'supervisor';
}

/** Ballot holders of a body for `roleId` in `groupId` (candidates excluded by runVote). */
export function votersFor(
  world: World,
  data: GameData,
  groupId: string,
  roleId: string,
  body: VoteBody,
): Voter[] {
  const cfg = data.balance.career.votes;
  const group = world.groups[groupId];
  if (!group) return [];
  const leader = groupLeaderId(group);
  const weightOf = (id: string): number => {
    if (id === leader) return cfg.leaderWeight;
    return world.members[id]?.historic ? cfg.historicWeight : 1;
  };
  switch (body) {
    case 'supervisor': {
      const sup = supervisorFor(data, group, roleId);
      return sup ? [{ id: sup, weight: 1 }] : [];
    }
    case 'board': {
      const ids = new Set(boardMemberIds(world, data, group));
      for (const m of groupMembers(world, group)) if (m.historic) ids.add(m.id);
      if (leader) ids.add(leader);
      return group.memberIds.filter((id) => ids.has(id)).map((id) => ({ id, weight: weightOf(id) }));
    }
    case 'assembly':
      return groupMembers(world, group)
        .filter((m) => m.historic || memberLevel(data, m) >= 1)
        .map((m) => ({ id: m.id, weight: weightOf(m.id) }));
    case 'curva': {
      const out: Voter[] = [];
      for (const gid of followedCurvaGroupIds(world)) {
        const g = world.groups[gid];
        const l = g ? groupLeaderId(g) : null;
        if (g && l) out.push({ id: l, weight: g.stats.respect / data.balance.group.curva.voteRespectDivisor });
      }
      return out;
    }
  }
}

export type VoteTerms = Record<VoteReason, number>;

/** What `voterId` weighs of `candidateId`, term by term. */
export function voterTerms(world: World, data: GameData, voterId: string, candidateId: string, roleId: string): VoteTerms {
  const w = data.balance.career.votes.weights;
  const v = world.members[voterId];
  const c = world.members[candidateId];
  if (!v || !c) return { score: 0, relation: 0, faction: 0, ideology: 0, trust: 0 };
  const faction = v.factionId === null || c.factionId === null ? 0 : v.factionId === c.factionId ? 1 : -1;
  return {
    score: (w.score * candidacyScore(world, data, candidateId, roleId, voterId).total) / 100,
    relation: (w.relation * getRelation(world, voterId, candidateId)) / 100,
    faction: w.faction * faction,
    ideology: -w.ideology * personalFriction(v.ideology, c.ideology),
    trust: candidateId === world.protagonistId ? w.trust * trustTerm(world, data, voterId) : 0,
  };
}

/** Utility of `candidateId` for `voterId` without noise (exported for UI hints and tests). */
export function voterUtility(world: World, data: GameData, voterId: string, candidateId: string, roleId: string): number {
  const t = voterTerms(world, data, voterId, candidateId, roleId);
  return t.score + t.relation + t.faction + t.ideology + t.trust;
}

export function runVote(ctx: SimContext, req: VoteRequest): VoteResult {
  const { world, data, rng } = ctx;
  const cfg = data.balance.career.votes;
  const body = req.body ?? voteBodyFor(data, req.roleId);
  const candidates = req.candidates.filter((id) => world.members[id] !== undefined);
  const tally: Record<string, number> = {};
  for (const c of candidates) tally[c] = 0;
  const ballots: Ballot[] = [];
  let no = 0;
  const single = candidates.length === 1;
  for (const voter of votersFor(world, data, req.groupId, req.roleId, body)) {
    if (candidates.includes(voter.id)) continue;
    let choice: string | null;
    if (voter.id === world.protagonistId) {
      if (req.protagonistChoice === undefined) continue;
      choice =
        req.protagonistChoice !== null && candidates.includes(req.protagonistChoice)
          ? req.protagonistChoice
          : null;
    } else {
      let best: string | null = null;
      let bestU = -Infinity;
      for (const c of candidates) {
        const u = voterUtility(world, data, voter.id, c, req.roleId) + (req.bias?.[c] ?? 0) + rng.range(-cfg.noise, cfg.noise);
        if (u > bestU) {
          bestU = u;
          best = c;
        }
      }
      choice = single && bestU < cfg.singleCandidateBar ? null : best;
    }
    ballots.push({ voterId: voter.id, candidateId: choice, weight: voter.weight });
    if (choice === null) no += voter.weight;
    else tally[choice] = (tally[choice] ?? 0) + voter.weight;
  }
  let winnerId: string | null = null;
  if (single) {
    const c = candidates[0] as string;
    const yes = tally[c] ?? 0;
    const cast = yes + no;
    winnerId = cast > 0 && yes >= cfg.majority * cast ? c : null;
  } else {
    let best = -1;
    for (const c of candidates) {
      if ((tally[c] ?? 0) > best) {
        best = tally[c] ?? 0;
        winnerId = c;
      }
    }
    if (ballots.length === 0) winnerId = candidates[0] ?? null;
  }
  return { body, roleId: req.roleId, candidates, ballots, tally, no, winnerId };
}
