/** Followed-club match reports (world.matchReports): built from a finished LiveMatchState. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { LiveMatchState, MatchReport } from './liveTypes';
import { liveResult } from './liveEngine';

export function buildReport(s: LiveMatchState, played: boolean): MatchReport {
  return {
    matchId: s.matchId,
    date: s.date,
    kickoff: s.kickoff,
    kind: s.kind,
    competitionId: s.competitionId,
    homeId: s.home.clubId,
    awayId: s.away.clubId,
    result: structuredClone(liveResult(s)),
    played,
    events: s.events,
    stats: { home: { ...s.home.stats }, away: { ...s.away.stats } },
    minutesPlayed: s.minutesPlayed,
    support: { home: s.home.curva.base, away: s.away.curva.base },
    barometer: { home: s.home.curva.level, away: s.away.curva.level },
    trace: s.trace,
    footballerIds: [...s.home.squad, ...s.away.squad].map((f) => f.id),
    newsPublished: false,
    ...(s.curvaOut && { curvaOut: s.curvaOut }),
  };
}

/** Appends (or replaces) a report, keeping the newest balance liveMatch.keepReports. */
export function storeReport(world: World, data: GameData, report: MatchReport): void {
  // `?? []`: old saves replay matches in migrations before the v5 field exists.
  world.matchReports = (world.matchReports ?? []).filter((r) => r.matchId !== report.matchId);
  world.matchReports.push(report);
  const keep = data.balance.football.liveMatch.keepReports;
  if (world.matchReports.length > keep) world.matchReports.splice(0, world.matchReports.length - keep);
}

export function findReport(world: World, matchId: string): MatchReport | null {
  return world.matchReports.find((r) => r.matchId === matchId) ?? null;
}
