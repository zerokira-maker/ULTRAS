/**
 * What the protagonist hears about the life of the curva. Texts: i18n curvaMsg.<name>.title/.body.
 * Hegemony, splits, births and endings have theirs in sim/group/messages.ts (groupMsg.*).
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import type { Group } from '@/sim/group/types';
import { pushNews } from '@/sim/media/news';
import type { PhaseCause, PhaseKind } from './types';

const MSG = 'curvaMsg';

/** Inbox message. important: stops Continua. */
export function tell(
  ctx: SimContext,
  name: string,
  params: TextParams,
  opts: { important?: boolean; kind?: 'info' | 'news' } = {},
): void {
  pushMessage(ctx, {
    kind: opts.kind ?? 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params,
    important: opts.important ?? false,
  });
}

/** News feed only: never in the inbox, never stops Continua. */
export function announcePhase(ctx: SimContext, group: Group, kind: PhaseKind, cause: PhaseCause): void {
  pushNews(ctx, { key: `${MSG}.${kind}.${cause}`, params: { group: group.name }, scope: 'local' });
}

/** A group of our curva joined another one. */
export function announceMerger(ctx: SimContext, from: Group, into: Group, ours: 'no' | 'member' | 'leader'): void {
  const params = { group: from.name, other: into.name };
  if (ours === 'no') tell(ctx, 'merged', params, { kind: 'news' });
  // The leader just said yes: nothing he has to stop for.
  else tell(ctx, 'mergedUs', params, { kind: 'news', important: ours === 'member' });
  pushNews(ctx, { key: `${MSG}.merged`, params, scope: 'local' });
}
