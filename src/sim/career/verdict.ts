/**
 * Why a candidacy went the way it went: who was for him, who was not, and what he lacks.
 * Kept in career.verdicts (newest last); the message of the answer points to it (refId).
 */
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { fullName, getProtagonist } from '@/sim/members/people';
import type { CandidacyScore } from './promotion';
import type { CandidacyVerdict, ScoreTerm, VerdictVoice, VoteReason } from './types';
import { voterTerms, type VoteResult } from './votes';

const KEPT = 6;
const REASONS: readonly VoteReason[] = ['score', 'relation', 'faction', 'ideology', 'trust'];
const TERMS: readonly ScoreTerm[] = ['respect', 'attributes', 'seniority', 'relation', 'attendance'];

/** The (at most two) things that would help him most. */
export function weakTerms(data: GameData, score: CandidacyScore): ScoreTerm[] {
  const { weights, weakBelow } = data.balance.career.candidacy;
  const room = (k: ScoreTerm): number => weights[k] * (100 - score[k]);
  return TERMS.filter((k) => score[k] < weakBelow)
    .sort((a, b) => room(b) - room(a))
    .slice(0, 2);
}

/** What decided each ballot: his terms against those of the best of the others (alone: against the bar). */
export function voicesOf(world: World, data: GameData, vote: VoteResult): { yes: VerdictVoice[]; no: VerdictVoice[] } {
  const me = world.protagonistId;
  const others = vote.candidates.filter((c) => c !== me);
  const yes: VerdictVoice[] = [];
  const no: VerdictVoice[] = [];
  for (const b of [...vote.ballots].sort((x, y) => y.weight - x.weight)) {
    const m = world.members[b.voterId];
    if (!m) continue;
    const mine = voterTerms(world, data, b.voterId, me, vote.roleId);
    const against = b.candidateId && b.candidateId !== me ? b.candidateId : others[0];
    const other = against
      ? voterTerms(world, data, b.voterId, against, vote.roleId)
      : { score: data.balance.career.votes.singleCandidateBar, relation: 0, faction: 0, ideology: 0, trust: 0 };
    const pro = b.candidateId === me;
    const sign = pro ? 1 : -1;
    const why = REASONS.reduce((best, k) => (sign * (mine[k] - other[k]) > sign * (mine[best] - other[best]) ? k : best), 'score');
    (pro ? yes : no).push({ id: m.id, name: fullName(m), why });
  }
  return { yes, no };
}

export function keepVerdict(world: World, input: Omit<CandidacyVerdict, 'id' | 'date'>): string {
  const { career } = getProtagonist(world);
  const id = newId(world, 'verdict');
  career.verdicts = [...(career.verdicts ?? []), { ...input, id, date: world.date }].slice(-KEPT);
  return id;
}
