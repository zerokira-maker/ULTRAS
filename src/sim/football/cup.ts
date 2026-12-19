/**
 * National cup (balance/football.json -> cup): single-leg knockout, extra time
 * and penalties. Cup ranking = tier, then strength: the best clubs enter in the
 * latest rounds (e.g. 48 in R1, 8 in R2, top 8 in the round of 16).
 */
import type { GameDate } from '@/core/date';
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { cupSize } from '@/data/schemas/footballBalance';
import { onOrAfterWeekday, seasonDate } from './fixtures';
import { drawCup, isRoundComplete } from './knockout';
import { addRoundToAgenda, makeMatch, tierOfClub } from './state';
import type { CupRound, CupSeason } from './types';

/** Clubs ordered for the cup (best first): tier asc, strength desc, id. */
export function cupRanking(world: World, data: GameData, clubIds: readonly string[]): string[] {
  return clubIds.slice().sort((a, b) => {
    const t = tierOfClub(world, data, a) - tierOfClub(world, data, b);
    if (t !== 0) return t;
    const s = (world.clubs[b]?.strength ?? 0) - (world.clubs[a]?.strength ?? 0);
    if (s !== 0) return s;
    return a < b ? -1 : 1;
  });
}

export function cupRoundDate(data: GameData, season: number, roundIndex: number): GameDate {
  const cfg = data.balance.football.cup.rounds[roundIndex];
  if (!cfg) throw new Error(`No cup round ${roundIndex}`);
  return onOrAfterWeekday(seasonDate(data, season, cfg.date), cfg.weekday);
}

/** Creates the cup of a season: rounds with dates and entrants, nothing drawn yet. */
export function planCup(world: World, data: GameData, season: number): CupSeason {
  const cfg = data.balance.football.cup;
  const ranked = cupRanking(world, data, Object.keys(world.clubs)).slice(0, cupSize(cfg));
  // Assign entrants from the last round backwards: best clubs enter latest.
  const entrants: string[][] = cfg.rounds.map(() => []);
  let cursor = 0;
  for (let i = cfg.rounds.length - 1; i >= 0; i--) {
    const n = cfg.rounds[i]?.newEntrants ?? 0;
    entrants[i] = ranked.slice(cursor, cursor + n);
    cursor += n;
  }
  const rounds: CupRound[] = cfg.rounds.map((r, i) => ({
    key: r.key,
    date: cupRoundDate(data, season, i),
    matches: [],
    byes: [],
    entrants: entrants[i] ?? [],
    drawn: false,
    neutral: r.neutralVenue ?? false,
    kickoff: r.kickoff,
  }));
  return { cupId: data.world.leagues.cup.id, rounds, winnerId: null, runnerUpId: null };
}

/** Draws round `index`: previous round winners + this round's entrants. */
export function drawCupRound(world: World, data: GameData, index: number, rng: Rng): void {
  const cup = world.football.cup;
  const round = cup.rounds[index];
  if (!round || round.drawn) return;
  const prev = cup.rounds[index - 1];
  const qualified = prev
    ? prev.matches.map((m) => m.result?.winnerId).filter((id): id is string => !!id)
    : [];
  const ranked = cupRanking(world, data, [...qualified, ...round.entrants]);
  // A late draw (round date already passed) is played as soon as possible.
  if (round.date <= world.date) round.date = world.date;
  const pairs = drawCup(ranked, rng, data.balance.football.cup.homeTeam);
  round.matches = pairs.map(([home, away], i) =>
    makeMatch(
      `${world.football.season}-cup-${round.key}-m${i + 1}`,
      round.date,
      round.kickoff,
      home,
      away,
      round.neutral,
    ),
  );
  round.drawn = true;
  addRoundToAgenda(world, data, round, 'cup', cup.cupId);
}

/**
 * After matches are played: draws the next round when the previous one is
 * complete, records winner and runner-up after the final. Idempotent.
 */
export function advanceCup(world: World, data: GameData, rng: Rng): void {
  const cup = world.football.cup;
  for (let i = 0; i < cup.rounds.length; i++) {
    const round = cup.rounds[i] as CupRound;
    if (!round.drawn || !isRoundComplete(round)) return;
    const next = cup.rounds[i + 1];
    if (next && !next.drawn) {
      drawCupRound(world, data, i + 1, rng);
      return;
    }
    if (!next && cup.winnerId === null) {
      const final = round.matches[0];
      if (final?.result?.winnerId) {
        cup.winnerId = final.result.winnerId;
        cup.runnerUpId = final.result.winnerId === final.home ? final.away : final.home;
      }
    }
  }
}
