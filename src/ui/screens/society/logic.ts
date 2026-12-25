/** Pure UI logic of the society screen (relation, requests, campaign, closed sector). Tested in tests/clubUi.test.ts. */
import type { GameDate } from '@/core/date';
import type { ClubEpisode } from '@/sim/club/types';
import type { ClosureView, ClubAffairsView, GroupStandingView, RequestView } from '@/sim/club/views';
import { sharedBlock } from '../fanbases/logic';

/** clubUi.relation.band.<band>: only a word next to the number, nothing in the game depends on it. */
export type RelationBand = 'hostile' | 'tense' | 'neutral' | 'good' | 'excellent';

export function relationBand(relation: number): RelationBand {
  if (relation <= -60) return 'hostile';
  if (relation <= -20) return 'tense';
  if (relation < 20) return 'neutral';
  return relation < 60 ? 'good' : 'excellent';
}

export function splitStandings(groups: readonly GroupStandingView[]) {
  return { own: groups.find((g) => g.own) ?? null, others: groups.filter((g) => !g.own) };
}

/** Why he cannot speak for the group with the club, said once instead of the buttons. Null: he can. */
export function speakReason({
  speaks,
  requests,
  talk,
}: Pick<ClubAffairsView, 'speaks' | 'requests' | 'talk'>) {
  if (speaks) return null;
  return talk.blockedKey ?? requests.find((r) => r.blockedKey !== null)?.blockedKey ?? 'error.club.role';
}

/** Reason common to every kind that could be asked, to be said once. */
export const requestsBlock = (requests: readonly RequestView[]): string | null =>
  sharedBlock(requests.filter((r) => r.state === null));

/** The leader (`leads`) chooses until the day before; with no match scheduled there is nothing to choose yet. */
export function closureAccess(
  { yours, match }: ClosureView,
  leads: boolean,
  today: GameDate,
): { buttons: boolean; reason: string | null } {
  if (!leads) return { buttons: false, reason: 'error.club.leaderOnly' };
  if (match === null) return { buttons: false, reason: null };
  if (match.date <= today) return { buttons: false, reason: 'error.club.closureLate' };
  return { buttons: yours, reason: null };
}

/** Text of an episode. `request`: i18n key of the {request} param, when it is about one. */
export function episodeText({ kind, name, request }: ClubEpisode) {
  return {
    key: `society.episode.${kind}`,
    params: { name: name ?? '' },
    request: request ? `society.request.${request}.name` : null,
  };
}
