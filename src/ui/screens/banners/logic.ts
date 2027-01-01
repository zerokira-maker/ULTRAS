/** Pure UI logic of the «Pezze» screen. */
import type { BannerTheftView } from '@/sim/banners/views';

export const BANNERS_TABS = ['ours', 'history'] as const;
export type BannersTab = (typeof BANNERS_TABS)[number];

export interface BannersUiState {
  tab: BannersTab;
  /** '' = every fanbase. */
  club: string;
  twins: boolean;
}

export const BANNERS_DEFAULT: BannersUiState = { tab: 'ours', club: '', twins: false };

/** Rows drawn at first, and added each time. */
export const HISTORY_STEP = 40;

export function filterThefts(list: readonly BannerTheftView[], { club, twins }: Pick<BannersUiState, 'club' | 'twins'>): BannerTheftView[] {
  return list.filter((t) => (!twins || t.twins) && (club === '' || t.by.clubId === club || t.from.clubId === club));
}
