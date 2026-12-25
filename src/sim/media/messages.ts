/** What the protagonist hears about media and social. Texts: i18n mediaMsg.<name>.title/.body, news.media.<name>. */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { MessagePerson, TextParams } from '@/core/world';
import { clubDef } from '@/sim/football/defs';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { pushNews } from './news';

const MSG = 'mediaMsg';
const NEWS = ['news', 'media'].join('.');

/** Params of every text about the page and the statements of a group. */
export const groupParams = (ctx: Pick<SimContext, 'world' | 'data'>, group: Group): TextParams => ({
  group: group.name,
  club: clubDef(ctx.data, ctx.world.followedClubId).name,
});

/** Inbox message, only for a member of the group. important: stops Continua. */
export function tellMember(
  ctx: SimContext,
  group: Group,
  name: string,
  opts: { params?: TextParams; people?: MessagePerson[]; important?: boolean } = {},
): void {
  if (getProtagonist(ctx.world).groupId !== group.id) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: { ...groupParams(ctx, group), ...opts.params },
    people: opts.people ?? [],
    important: opts.important ?? false,
  });
}

/** About our group only (clubGroup): the tone of the news moves its image. */
export function mediaNews(ctx: SimContext, group: Group, name: string, params: TextParams = {}): void {
  pushNews(ctx, { key: `${NEWS}.${name}`, params: { ...groupParams(ctx, group), ...params } });
}
