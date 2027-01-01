/**
 * News (sez. 23), stored in world.news (oldest first, capped at balance text.maxNews): items created
 * by event effects and systems. Every item has an outlet; the ones about our group also a tone,
 * that moves its public image (desk.ts).
 *
 * Text: titleKey/bodyKey are resolved i18n keys (variants already picked); params as inbox.
 */
import type { GameDate } from '@/core/date';
import type { SimContext } from '@/core/system';
import { newId, type TextParams, type World } from '@/core/world';
import { resolveText } from '@/core/text';
import { clubGroup } from '@/sim/club/who';
import { twinnedClubs } from '@/sim/rivals/relations';
import { outletFor, toneFor } from './desk';
import { nudge } from './state';
import type { NewsTone } from './types';

export type NewsScope = 'local' | 'national';

export interface NewsItem {
  id: string;
  date: GameDate;
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  scope: NewsScope;
  important: boolean;
  /** src/data/world/outlets.json. */
  outletId: string;
  /** Null: not about our group (and news older than save v8). */
  tone: NewsTone | null;
  /** About a fanbase twinned with ours on that day (the 'twins' filter of the media). */
  twins?: true;
}

export interface NewNews {
  /** Base key: uses <key>.title and <key>.body (each may be a variant group). */
  key: string;
  params?: TextParams;
  scope?: NewsScope;
  important?: boolean;
  /** Fanbases it is about: marked when one is twinned with ours. */
  clubIds?: readonly string[];
  /** Said by the caller when the tie itself has just changed. */
  twins?: boolean;
}

const aboutTwins = (world: World, clubIds: readonly string[] | undefined): boolean =>
  !!clubIds && twinnedClubs(world, world.followedClubId).some((id) => clubIds.includes(id));

export function pushNews(ctx: SimContext, input: NewNews): NewsItem {
  const { world, data } = ctx;
  const group = clubGroup(world);
  const scope = input.scope ?? 'local';
  const id = newId(world, 'news');
  const titleKey = resolveText(ctx, `${input.key}.title`);
  const bodyKey = resolveText(ctx, `${input.key}.body`);
  const outlet = outletFor(data, world.seed, { id, bodyKey, scope });
  const tone = toneFor(world, data, group, { id, key: input.key }, outlet);
  const item: NewsItem = {
    id,
    date: world.date,
    titleKey,
    bodyKey,
    params: { ...(input.params ?? {}) },
    scope,
    important: input.important ?? false,
    outletId: outlet.id,
    tone,
    ...((input.twins || aboutTwins(world, input.clubIds)) && { twins: true as const }),
  };
  if (group && tone) nudge(group, { publicImage: tone * data.balance.media.tone.effect[scope] });
  world.news.push(item);
  const max = data.balance.text.maxNews;
  if (world.news.length > max) world.news.splice(0, world.news.length - max);
  return item;
}
