/**
 * What is told about merchandise, collections and parties. Inbox: only the group the protagonist belongs to or
 * frequents (i18n merchMsg.<name>); news: every group of the curva (news.merch.<name>).
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import { MERCH, type Merch } from '@/data/schemas/merchBalance';
import { groupLeaderId, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { pushNews } from '@/sim/media/news';
import { fullName } from '@/sim/members/people';
import type { Pieces } from './merch';

const MSG = 'merchMsg';
const NEWS = ['news', 'merch'].join('.');

export const MERCH_MESSAGES = ['ordered', 'soldOut', 'leftover', 'collection', 'partyPlanned', 'party'] as const;
export type MerchMessage = (typeof MERCH_MESSAGES)[number];
/** bodyPoor: few gave, few came, or old pieces are thrown away too; bodyThrown: only those; bodyGood: a full party. */
export type MerchBody = 'body' | 'bodyPoor' | 'bodyThrown' | 'bodyGood';
export const MERCH_NEWS = ['newLine', 'collection', 'party', 'partyFlop'] as const;
export type MerchNews = (typeof MERCH_NEWS)[number];

/** "a, b and c", each one an i18n key to resolve when it is shown. */
const listOf = (keys: string[]): string =>
  keys.length < 2 ? keys.join('') : `${keys.slice(0, -1).join(', ')} $t(merch.and) ${keys.at(-1)}`;

/** "the scarves and the hoodies". */
export const theMerch = (types: readonly Merch[]): string => listOf(types.map((type) => `$t(merch.the.${type})`));
/** "scarves, hoodies". */
export const withNames = (types: readonly Merch[]): string => types.map((type) => `$t(merch.many.${type})`).join(', ');
/** "scarves (25), hoodies (10)". */
export const withCounts = (pieces: Pieces): string =>
  MERCH.filter((type) => pieces[type] > 0).map((type) => `$t(merch.many.${type}) (${pieces[type]})`).join(', ');

export function tellMerch(ctx: SimContext, group: Group, name: MerchMessage, params: TextParams, body: MerchBody = 'body'): void {
  const { world } = ctx;
  if (protagonistGroupId(world) !== group.id) return;
  const leader = world.members[groupLeaderId(group) ?? ''];
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.${body}`),
    params: { group: group.name, ...(leader && { leader: fullName(leader) }), ...params },
    ...(leader && leader.id !== world.protagonistId && { people: [{ id: leader.id, name: fullName(leader) }] }),
  });
}

export function merchNews(ctx: SimContext, group: Group, name: MerchNews, params: TextParams): void {
  pushNews(ctx, { key: `${NEWS}.${name}`, params: { group: group.name, ...params }, scope: 'local' });
}
