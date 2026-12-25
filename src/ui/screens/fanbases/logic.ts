/** Pure UI logic of the fanbases screen (scope, filter, selection). Tested in tests/fanbasesUi.test.ts. */
import type {
  FanbasePairView,
  RivalryChangeView,
  RivalryEpisodeView,
  TieActionView,
  TieView,
} from '@/sim/rivals/views';
import { RIVALRY_TYPES, type RivalryType, type TieAction } from '@/sim/rivals/types';

/** The pairs of the followed club, or every pair in Italy. */
export type FanbasesScope = 'own' | 'all';
export type FanbasesTypeFilter = RivalryType | 'all';

export interface FanbasesUiState {
  scope: FanbasesScope;
  type: FanbasesTypeFilter;
  /** Selected pair; null = the first row. Never a row the scope or the filter hides. */
  key: string | null;
}

export const FANBASES_DEFAULT: FanbasesUiState = { scope: 'own', type: 'all', key: null };

type Pairs = readonly FanbasePairView[];

const inScope = (pairs: Pairs, scope: FanbasesScope) => pairs.filter((p) => scope === 'all' || p.own);

/** Types found in the scope, from the best relation to the worst. */
export function typesIn(pairs: Pairs, scope: FanbasesScope): RivalryType[] {
  const present = new Set(inScope(pairs, scope).map((p) => p.type));
  return RIVALRY_TYPES.filter((type) => present.has(type));
}

export function visiblePairs(pairs: Pairs, { scope, type }: FanbasesUiState): FanbasePairView[] {
  return inScope(pairs, scope).filter((p) => type === 'all' || p.type === type);
}

export function selectedPair(rows: Pairs, key: string | null): FanbasePairView | null {
  return rows.find((p) => p.key === key) ?? rows[0] ?? null;
}

const dropHiddenKey = (pairs: Pairs, state: FanbasesUiState): FanbasesUiState =>
  visiblePairs(pairs, state).some((p) => p.key === state.key) ? state : { ...state, key: null };

export function withSelected(state: FanbasesUiState, key: string): FanbasesUiState {
  return { ...state, key };
}

export function withType(pairs: Pairs, state: FanbasesUiState, type: FanbasesTypeFilter): FanbasesUiState {
  return dropHiddenKey(pairs, { ...state, type });
}

/** A filter with no match in the new scope is dropped: its button would not be there. */
export function withScope(pairs: Pairs, state: FanbasesUiState, scope: FanbasesScope): FanbasesUiState {
  const type = state.type !== 'all' && typesIn(pairs, scope).includes(state.type) ? state.type : 'all';
  return dropHiddenKey(pairs, { ...state, scope, type });
}

/** Selects the pair of a change, widening scope and filter only if they would hide it. */
export function openChange(pairs: Pairs, state: FanbasesUiState, change: RivalryChangeView): FanbasesUiState {
  const next = { ...state, scope: change.own ? state.scope : ('all' as const), key: change.key };
  return visiblePairs(pairs, next).some((p) => p.key === change.key) ? next : { ...next, type: 'all' };
}

/** The history comes newest first. */
export function lastEpisode(pair: FanbasePairView): RivalryEpisodeView | null {
  return pair.history[0] ?? null;
}

export function signedDelta(delta: number): string {
  const n = Math.round(delta);
  return n > 0 ? `+${n}` : n < 0 ? String(n) : '0';
}

/** Nothing to do and nothing to wait for: the pair has no diplomacy section. */
export function showsTie(tie: TieView | null): tie is TieView {
  return tie !== null && (tie.pending !== null || tie.actions.length > 0);
}

/** Reason that blocks every action (two or more), to be said once. null: each action says its own. */
export function sharedBlock(actions: readonly { blockedKey: string | null }[]): string | null {
  const key = actions[0]?.blockedKey ?? null;
  return actions.length > 1 && actions.every((a) => a.blockedKey === key) ? key : null;
}

/** A break is named after what is being broken. */
export type TieLabel = 'twin' | 'breakTwinned' | 'breakFriendly';

export function tieLabel(action: TieAction, type: RivalryType): TieLabel {
  if (action === 'twin') return 'twin';
  return type === 'twinned' ? 'breakTwinned' : 'breakFriendly';
}

export const tieConfirmKey = (label: TieLabel, alone: boolean) =>
  `fanbasesUi.tie.confirm.${label}.${alone ? 'alone' : 'vote'}`;

export const tiePendingKey = (stage: 'vote' | 'answer') =>
  `fanbasesUi.tie.${stage === 'vote' ? 'pendingVote' : 'pendingAnswer'}`;

export const tieFactorKey = ({ key, good }: Pick<TieActionView['factors'][number], 'key' | 'good'>) =>
  `fanbasesUi.tie.factor.${key}.${good ? 'good' : 'bad'}`;

/** clubId: the other fanbase, never ours. */
export const tieCommand = (action: TieAction, clubId: string) => ({
  type: action === 'twin' ? ('proposeTwinning' as const) : ('breakTie' as const),
  clubId,
});
