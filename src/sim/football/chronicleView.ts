/**
 * Chronicle view model for the match screen: match centre (score, stats, barometers)
 * plus the text lines of the events after `sinceSeq` and the pacing table.
 * Read-only; lines come from the pure chronicle.ts (rebuilt from the first event, so
 * incremental polling and the final report agree).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ChronicleBalance } from '@/data/schemas/chronicleBalance';
import { hasTrait, realWeather, type Weather } from '@/sim/weather/weather';
import { buildChronicle, type ChronicleContext, type ChronicleLine, type ChronicleWeather } from './chronicle';
import { clubDef } from './defs';
import { getMatchCentre, type MatchCentreView } from './liveViews';
import type { MatchReport, Side } from './liveTypes';
import { isDerby } from './matchNews';
import { findReport } from './report';

export interface MatchChronicleView {
  /** Centre without events (the lines carry them). */
  centre: MatchCentreView;
  /** Side of the followed club in this match. */
  followedSide: Side;
  /** Lines of the events with seq > sinceSeq. */
  lines: ChronicleLine[];
  lastSeq: number;
  pacing: ChronicleBalance['pacing'];
}

/** The opening says the strongest thing: rain, then heat or cold, then wind, then the sky. */
export function chronicleWeather(data: GameData, w: Weather): ChronicleWeather {
  const [rain, heat, cold, wind] = (['rain', 'heat', 'cold', 'wind'] as const).map((x) => hasTrait(data, w, x)) as [boolean, boolean, boolean, boolean];
  const opening = rain ? w.sky : heat ? 'heat' : cold ? 'cold' : wind ? 'wind' : w.sky;
  return { opening, rain, heat, cold, wind };
}

function recordOf(world: World, matchId: string): Pick<MatchReport, 'events' | 'curvaOut' | 'guestsOut'> | null {
  return world.liveMatch?.matchId === matchId ? world.liveMatch : findReport(world, matchId);
}

export function getMatchChronicle(
  world: World,
  data: GameData,
  matchId?: string,
  sinceSeq = 0,
): MatchChronicleView | null {
  const full = getMatchCentre(world, data, matchId, Number.MAX_SAFE_INTEGER);
  if (!full) return null;
  const followedSide: Side = full.home.club.id === world.followedClubId ? 'home' : 'away';
  const own = followedSide === 'home' ? full.home.club : full.away.club;
  const rival = followedSide === 'home' ? full.away.club : full.home.club;
  const record = recordOf(world, full.matchId);
  const ctx: ChronicleContext = {
    matchId: full.matchId,
    followedSide,
    followedClubId: world.followedClubId,
    club: clubDef(data, own.id).name,
    opponent: clubDef(data, rival.id).name,
    weather: chronicleWeather(data, realWeather(world, data, { home: full.home.club.id, date: full.date, kickoff: full.kickoff })),
    footballers: Object.fromEntries(Object.entries(full.footballers).map(([id, f]) => [id, { name: f.name }])),
    text: data.text,
    cfg: data.balance.chronicle,
    derby: isDerby(data, own.id, rival.id),
    ...(record?.curvaOut && { curvaOut: record.curvaOut }),
    ...(record?.guestsOut && { guestsOut: true }),
  };
  const lines = buildChronicle(record?.events ?? [], ctx).filter((l) => l.seq > sinceSeq);
  return {
    centre: full,
    followedSide,
    lines,
    lastSeq: full.lastSeq,
    pacing: data.balance.chronicle.pacing,
  };
}
