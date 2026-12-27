/** Measures of the government about the stands (sez. 22.2). Rules: decide.ts; who reads them: measures.ts. */
import type { GameDate } from '@/core/date';
import type { FactKind, MeasureKind } from '@/data/schemas/politicsBalance';

type ID = string;

/** Something serious around a match. `ours`: our curva was in it. */
export interface Fact {
  kind: FactKind | 'ours';
  date: GameDate;
  home: ID;
  away: ID;
}

/** Why a measure was taken: the last serious fact, or no fact at all. */
export type Cause = Fact | { kind: 'climate' };

export interface Measure {
  id: ID;
  kind: MeasureKind;
  /** Only for the matches played in this region (clubs.json); null = everywhere. */
  region: string | null;
  season: number;
  decidedOn: GameDate;
  /** First and last day. */
  from: GameDate;
  until: GameDate;
  cause: Cause;
}

export interface PoliticsState {
  /** Announced or in force. */
  measures: Measure[];
  /** Ended, newest last (balance politics.keep). */
  past: Measure[];
  /** Newest last (balance politics.keep). */
  facts: Fact[];
  /** 0-100: how much the government feels it must do something. */
  tension: number;
}

export const emptyPoliticsState = (): PoliticsState => ({ measures: [], past: [], facts: [], tension: 0 });
