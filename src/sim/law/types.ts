/**
 * Law enforcement state (sez. 19), stored in world.law. Heat lives on members
 * (status.heat) and groups (stats.heat); DASPO on members (status.daspo).
 * Post-MVP (not modelled yet): trials, informers, detailed searches.
 */
import type { GameDate } from '@/core/date';

type ID = string;

export interface QuestoreState {
  /** 0-100: how hard the questura comes down (police chance, DASPO length, searches). */
  severity: number;
  since: GameDate;
}

export interface LawState {
  questore: QuestoreState;
  /** Last search of each group's material (group id -> date). */
  lastSearch: Record<ID, GameDate>;
  /** Last time the protagonist was summoned to the questura. */
  lastConvocation: GameDate | null;
}

export function emptyLawState(date: GameDate, severity: number): LawState {
  return { questore: { severity, since: date }, lastSearch: {}, lastConvocation: null };
}
