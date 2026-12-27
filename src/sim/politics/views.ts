/**
 * View model of the measures (screen Questura, tab Situazione). Read-only.
 * Labels: politics.kind.<kind>.{name|what}, politics.why.<cause>, politics.outlook.<outlook>.
 */
import { diffDays, type GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { MeasureCause, MeasureKind } from '@/data/schemas/politicsBalance';
import { clubDef } from '@/sim/football/defs';
import { allMatches } from '@/sim/football/state';
import { outlookOf } from './decide';
import { touchesUs } from './measures';
import { whereKey } from './texts';
import type { Measure } from './types';

export interface MeasureView {
  id: string;
  kind: MeasureKind;
  whereKey: string;
  from: GameDate;
  until: GameDate;
  started: boolean;
  /** To the end, or to the start when it has not started. */
  daysLeft: number;
  cause: { kind: MeasureCause; home: string; away: string; date: GameDate | null };
  /** It keeps the away fans out. */
  bans: boolean;
  /** Our matches still to play where it counts, soonest first. */
  matches: { matchId: string; date: GameDate; opponent: string; home: boolean }[];
}

export interface PoliticsView {
  outlook: 'low' | 'medium' | 'high';
  measures: MeasureView[];
  /** Newest first. */
  past: { id: string; kind: MeasureKind; whereKey: string; from: GameDate; until: GameDate }[];
}

function matchesOf(world: World, data: GameData, m: Measure): MeasureView['matches'] {
  const us = world.followedClubId;
  return [...allMatches(world)]
    .map((l) => l.match)
    .filter((x) => (x.home === us || x.away === us) && !x.result && touchesUs(world, data, m, x))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((x) => ({ matchId: x.id, date: x.date, opponent: clubDef(data, x.home === us ? x.away : x.home).name, home: x.home === us }));
}

function measureView(world: World, data: GameData, m: Measure): MeasureView {
  const started = m.from <= world.date;
  const { cause } = m;
  return {
    id: m.id,
    kind: m.kind,
    whereKey: whereKey(m.region),
    from: m.from,
    until: m.until,
    started,
    daysLeft: diffDays(world.date, started ? m.until : m.from),
    cause:
      cause.kind === 'climate'
        ? { kind: cause.kind, home: '', away: '', date: null }
        : { kind: cause.kind, home: clubDef(data, cause.home).name, away: clubDef(data, cause.away).name, date: cause.date },
    bans: data.balance.politics.kinds[m.kind].effects.bans.length > 0,
    matches: matchesOf(world, data, m),
  };
}

export function getPoliticsView(world: World, data: GameData): PoliticsView {
  const { measures, past } = world.politics;
  return {
    outlook: outlookOf(world, data),
    measures: measures.map((m) => measureView(world, data, m)),
    past: [...past].reverse().map((m) => ({ id: m.id, kind: m.kind, whereKey: whereKey(m.region), from: m.from, until: m.until })),
  };
}
