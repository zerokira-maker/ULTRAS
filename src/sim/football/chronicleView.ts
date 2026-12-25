/**
 * Chronicle view model for the match screen: match centre (score, stats, barometers)
 * plus the text lines of the events after `sinceSeq` and the pacing table.
 * Read-only; lines come from the pure chronicle.ts (rebuilt from the first event, so
 * incremental polling and the final report agree).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ChronicleBalance } from '@/data/schemas/chronicleBalance';
import { buildChronicle, type ChronicleContext, type ChronicleLine } from './chronicle';
import { clubDef } from './defs';
import { getMatchCentre, type MatchCentreView } from './liveViews';
import type { MatchReport, Side } from './liveTypes';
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

function recordOf(world: World, matchId: string): Pick<MatchReport, 'events' | 'curvaOut'> | null {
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
    month: Number(full.date.split('-')[1]),
    footballers: Object.fromEntries(Object.entries(full.footballers).map(([id, f]) => [id, { name: f.name }])),
    text: data.text,
    cfg: data.balance.chronicle,
    ...(record?.curvaOut && { curvaOut: record.curvaOut }),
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
