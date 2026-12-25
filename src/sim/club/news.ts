/** What the protagonist hears about the club. Texts: i18n clubMsg.<name>.title/.body, news.clubLife.<name>. */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import { clubDef } from '@/sim/football/defs';
import { protagonistGroupId } from '@/sim/group/queries';
import { pushNews } from '@/sim/media/news';

const MSG = 'clubMsg';
const NEWS = ['news', 'clubLife'].join('.');

/** Inbox message. important: stops Continua. */
export function tell(ctx: SimContext, name: string, params: TextParams, important = false): void {
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: { club: followedName(ctx), ...params },
    important,
  });
}

/** The same, about the business of a group: only for who belongs to it or frequents it. */
export function tellGroup(ctx: SimContext, groupId: string, name: string, params: TextParams, important = false): void {
  if (protagonistGroupId(ctx.world) !== groupId) return;
  tell(ctx, name, { group: ctx.world.groups[groupId]?.name ?? '', ...params }, important);
}

export function clubNews(ctx: SimContext, name: string, params: TextParams = {}): void {
  pushNews(ctx, { key: `${NEWS}.${name}`, params: { club: followedName(ctx), ...params }, scope: 'local' });
}

const followedName = (ctx: SimContext): string => clubDef(ctx.data, ctx.world.followedClubId).name;
