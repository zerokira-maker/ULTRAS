/** Pure UI logic of the curva screen (trends, common decisions, mediation, story). Tested in tests/curvaUi.test.ts. */
import type { CurvaTableView, CurvaTrendView, MediationView } from '@/sim/curva/views';
import type { CurvaEpisode, CurvaVoice, PhaseKind } from '@/sim/curva/types';
import { sharedBlock, signedDelta } from '../fanbases/logic';

/** Always next to the word, never alone. */
export const TREND_ARROW: Record<PhaseKind, string> = { rise: '↑', steady: '→', fall: '↓' };

/** Params of curvaUi.trend.delta; null: the group has no two month ends to compare yet. */
export function trendDelta(trend: CurvaTrendView | undefined) {
  if (!trend || trend.months === 0) return null;
  return { respect: signedDelta(trend.respect), size: signedDelta(trend.size), months: trend.months };
}

/** curvaUi.confirm.<mode>: the capo ultras decides alone, the others put it to the vote. */
export const confirmMode = (voice: CurvaVoice) => (voice === 'capo' ? 'alone' : 'vote');

/** curvaUi.table.<label> */
export const commonLabel = (voice: CurvaVoice) => (voice === 'capo' ? 'decide' : 'propose');

export const optionActions = (table: CurvaTableView): boolean => table.voice !== null && table.decision === null;

/** Reason common to every option, to be said once. Without a voice it is said already (noVoice). */
export const optionsBlock = (table: CurvaTableView): string | null =>
  optionActions(table) ? sharedBlock(table.options) : null;

/** The decision the whole curva follows at a match. */
export function approvedFor(table: CurvaTableView, matchId: string): CurvaTableView['decision'] {
  return table.match?.id === matchId && table.decision?.stage === 'approved' ? table.decision : null;
}

export function mediationOf(mediations: readonly MediationView[], a: string, b: string): MediationView | null {
  return mediations.find((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a)) ?? null;
}

/**
 * Who has no role to mediate sees no buttons: the reason, equal on every row, is said once above
 * (or not at all without a voice, since the common decisions say it already).
 */
export function mediationAccess(
  voice: CurvaVoice | null,
  mediations: readonly MediationView[],
): { buttons: boolean; reason: string | null } {
  if (voice === null || mediations.length === 0) return { buttons: false, reason: null };
  if (voice === 'hegemon') return { buttons: false, reason: mediations[0]?.blockedKey ?? null };
  return { buttons: true, reason: sharedBlock(mediations) };
}

/** Text of an episode. `common`: i18n key of the {decision} param, when it is about one. */
export function episodeText({ kind, group, other, common }: CurvaEpisode) {
  return {
    key: `curva.episode.${kind}`,
    params: { group, other: other ?? '' },
    common: common ? `curva.common.${common}.name` : null,
  };
}

/** Where the focus goes when its button is gone: the first of `keys` still on the screen. */
export function nextFocus(keys: readonly string[], exists: (key: string) => boolean): string | null {
  return keys.find(exists) ?? null;
}
