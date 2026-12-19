/**
 * News (sez. 23), stored in world.news (oldest first, capped at balance text.maxNews).
 * M2: items created by event effects and systems. M7 adds outlets, social, public image.
 *
 * Text: titleKey/bodyKey are resolved i18n keys (variants already picked); params as inbox.
 */
import type { GameDate } from '@/core/date';
import type { SimContext } from '@/core/system';
import { newId, type TextParams } from '@/core/world';
import { resolveText } from '@/core/text';

export type NewsScope = 'local' | 'national';

export interface NewsItem {
  id: string;
  date: GameDate;
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  scope: NewsScope;
  important: boolean;
}

export interface NewNews {
  /** Base key: uses <key>.title and <key>.body (each may be a variant group). */
  key: string;
  params?: TextParams;
  scope?: NewsScope;
  important?: boolean;
}

export function pushNews(ctx: SimContext, input: NewNews): NewsItem {
  const { world } = ctx;
  const params = { ...(input.params ?? {}) };
  const item: NewsItem = {
    id: newId(world, 'news'),
    date: world.date,
    titleKey: resolveText(ctx, `${input.key}.title`),
    bodyKey: resolveText(ctx, `${input.key}.body`),
    params,
    scope: input.scope ?? 'local',
    important: input.important ?? false,
  };
  world.news.push(item);
  const max = ctx.data.balance.text.maxNews;
  if (world.news.length > max) world.news.splice(0, world.news.length - max);
  return item;
}
