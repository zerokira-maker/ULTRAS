/**
 * Knockout helpers shared by the cup and the promotion playoffs.
 *
 * Playoff bracket (seeded, single leg, higher seed hosts):
 *   bracket size P = winners * 2^ceil(log2(n / winners)); the best P - n seeds
 *   get a bye in round 1; every round pairs best remaining seed vs worst.
 * Cup draw: participants ranked; top half vs shuffled bottom half.
 */
import type { Rng } from '@/core/rng';
import { nextPow2 } from './math';
import type { Pairing } from './fixtures';
import type { KnockoutRound } from './types';

/** Pairs best vs worst. `ranked` is best first; the better club is listed first (home). */
export function pairBestVsWorst(ranked: readonly string[]): Pairing[] {
  const out: Pairing[] = [];
  for (let i = 0; i < ranked.length / 2; i++)
    out.push([ranked[i] as string, ranked[ranked.length - 1 - i] as string]);
  return out;
}

/** First playoff round: byes for the best seeds, the rest paired best vs worst. */
export function firstPlayoffRound(
  seeds: readonly string[],
  winners: number,
): { pairs: Pairing[]; byes: string[] } {
  if (seeds.length <= winners) return { pairs: [], byes: seeds.slice() };
  const size = winners * nextPow2(Math.ceil(seeds.length / winners));
  const byeCount = size - seeds.length;
  return { pairs: pairBestVsWorst(seeds.slice(byeCount)), byes: seeds.slice(0, byeCount) };
}

/** Clubs still alive after a completed knockout round (byes + winners), in seed order. */
export function survivors(round: KnockoutRound, seedOrder: readonly string[]): string[] {
  const alive = new Set(round.byes);
  for (const m of round.matches) if (m.result?.winnerId) alive.add(m.result.winnerId);
  return seedOrder.filter((id) => alive.has(id));
}

export function isRoundComplete(round: KnockoutRound): boolean {
  return round.matches.length > 0 && round.matches.every((m) => m.result !== null);
}

/**
 * Seeded cup draw: `ranked` best first. The top half meets a shuffled bottom
 * half; with homeTeam 'higherRanked' the top-half club hosts.
 */
export function drawCup(
  ranked: readonly string[],
  rng: Rng,
  homeTeam: 'higherRanked' | 'lowerRanked',
): Pairing[] {
  const half = ranked.length / 2;
  const top = ranked.slice(0, half);
  const bottom = rng.shuffle(ranked.slice(half));
  return top.map((club, i) => {
    const other = bottom[i] as string;
    return homeTeam === 'higherRanked' ? [club, other] : [other, club];
  });
}
