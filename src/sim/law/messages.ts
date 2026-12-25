/** What the protagonist hears about justice and security. Texts: i18n lawMsg.<name>.title/.body, news.law.<name>. */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { personParams, resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import { peopleNamed } from '@/sim/events/context';
import type { Group } from '@/sim/group/types';
import { groupParams } from '@/sim/media/messages';
import { pushNews } from '@/sim/media/news';
import { fullName, getProtagonist } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';

const MSG = 'lawMsg';
const NEWS = ['news', 'law'].join('.');

interface TellOptions {
  /** {member}. */
  member?: Member | undefined;
  params?: TextParams;
  /** Stops Continua. */
  important?: boolean;
}

function send(ctx: SimContext, name: string, { member, params, important }: TellOptions): void {
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: { ...(member && personParams('member', fullName(member), member.gender)), ...params },
    people: member ? peopleNamed(ctx.world, { actors: { member: member.id }, params: {} }) : [],
    important: important ?? false,
  });
}

/** About himself: he always knows. */
export const tellOwn = (ctx: SimContext, name: string, params: TextParams): void =>
  send(ctx, name, { params, important: true });

/** Only when he is a member of the group. */
export function tellGroup(ctx: SimContext, group: Group, name: string, opts: TellOptions = {}): void {
  if (getProtagonist(ctx.world).groupId !== group.id) return;
  send(ctx, name, { ...opts, params: { ...groupParams(ctx, group), ...opts.params } });
}

/** About our group, never with the name of a member. Several arrests in a day are one piece of news. */
export function lawNews(ctx: SimContext, group: Group, name: string): void {
  const key = `${NEWS}.${name}`;
  const { news, date } = ctx.world;
  if (news.some((n) => n.date === date && n.titleKey.startsWith(`${key}.`))) return;
  pushNews(ctx, { key, params: groupParams(ctx, group) });
}
