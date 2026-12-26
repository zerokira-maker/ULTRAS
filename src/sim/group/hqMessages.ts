/**
 * What is told about the places of the groups. Inbox: only the group the protagonist belongs to or
 * frequents (i18n hqMsg.<name>); news: every group of the curva (news.hq.<name>).
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import { pushNews } from '@/sim/media/news';
import { fullName } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';
import { placeKey, type Place } from './hq';
import { protagonistGroupId } from './queries';
import type { Group } from './types';

const MSG = 'hqMsg';
const NEWS = ['news', 'hq'].join('.');

/** "a small place" / "the small place", for the texts. */
export const placeName = (place: Place): string => `$t(hqPlace.a.${placeKey(place)})`;
export const thePlaceName = (place: Place): string => `$t(hqPlace.the.${placeKey(place)})`;

export type HqMessage = 'taken' | 'changed' | 'left' | 'refused' | 'refusedNone' | 'late' | 'evicted';
/** bodyHome: something did not fit; bodySearch: nothing leaves the homes now; bodySmaller: no to a smaller place. */
export type HqBody = 'body' | 'bodyHome' | 'bodySearch' | 'bodySmaller';
export type HqNews = 'taken' | 'changed' | 'left' | 'evicted';

export function tellHq(
  ctx: SimContext,
  group: Group,
  name: HqMessage,
  params: TextParams,
  { body = 'body', important = false, people = [] }: { body?: HqBody; important?: boolean; people?: Member[] } = {},
): void {
  if (protagonistGroupId(ctx.world) !== group.id) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.${body}`),
    params: { group: group.name, ...params },
    people: people.map((m) => ({ id: m.id, name: fullName(m) })),
    important,
  });
}

export function hqNews(ctx: SimContext, group: Group, name: HqNews, params: TextParams): void {
  pushNews(ctx, { key: `${NEWS}.${name}`, params: { group: group.name, ...params }, scope: 'local' });
}
