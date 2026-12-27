/**
 * What is told about the accounts. Inbox: only the group the protagonist belongs to (i18n accMsg.<name>); news: every
 * group of the curva (news.accounts.<name>). A theft nobody has found out is never told: it is only in the books.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { personParams, resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import { peopleNamed } from '@/sim/events/context';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { pushNews } from '@/sim/media/news';
import { fullName, getProtagonist } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';

const MSG = 'accMsg';
const NEWS = ['news', 'accounts'].join('.');

/** Every text of the accounts: the message and its bodies. */
export const ACCOUNTS_MESSAGES = {
  checkStarted: ['body'],
  checkResult: ['body', 'bodyUnclear'],
  settled: ['body', 'bodyRepay', 'bodyKept', 'bodyOwn', 'bodyOwnRepay', 'bodyOwnKept', 'bodyPaid', 'bodyDoubt'],
  repaid: ['body', 'bodyGone', 'bodyOwn'],
  leaked: ['body', 'bodyMine', 'bodyOwn'],
} as const;
export type AccountsMessage = keyof typeof ACCOUNTS_MESSAGES;
export const ACCOUNTS_NEWS = ['expelled', 'covered'] as const;
export type AccountsNews = (typeof ACCOUNTS_NEWS)[number];

export function tellAccounts<M extends AccountsMessage>(
  ctx: SimContext,
  group: Group,
  name: M,
  { member, params = {}, body = 'body' }: { member?: Member | undefined; params?: TextParams; body?: (typeof ACCOUNTS_MESSAGES)[M][number] | 'body' } = {},
): void {
  const { world } = ctx;
  if (getProtagonist(world).groupId !== group.id) return;
  const leader = world.members[groupLeaderId(group) ?? ''];
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.${body}`),
    params: {
      group: group.name,
      ...(leader && personParams('leader', fullName(leader), leader.gender)),
      ...(member && personParams('member', fullName(member), member.gender)),
      ...params,
    },
    people: member && member.id !== world.protagonistId ? peopleNamed(world, { actors: { member: member.id }, params: {} }) : [],
    important: name !== 'checkStarted',
  });
}

export function accountsNews(ctx: SimContext, group: Group, name: AccountsNews, params: TextParams): void {
  pushNews(ctx, { key: `${NEWS}.${name}`, params: { group: group.name, ...params }, scope: 'local' });
}
