/**
 * Inbox messages and news for the group bus events (subscribed in groupSystem.init).
 * Only what concerns the protagonist's group or the followed curva is reported. Texts:
 * i18n groupMsg.<name>.title / .body, params are proper nouns only.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { MessagePerson } from '@/core/world';
import { holdSeat } from '@/sim/career/appointments';
import { applicationBlockers } from '@/sim/career/promotion';
import { roleDef } from '@/sim/career/roles';
import { pushNews } from '@/sim/media/news';
import { fullName } from '@/sim/members/people';
import { protagonistGroupId } from './queries';


function say(
  ctx: SimContext,
  name: string,
  params: Record<string, string | number>,
  opts: {
    important?: boolean;
    news?: boolean;
    body?: string;
    people?: MessagePerson[];
    vacancies?: string[];
  } = {},
): void {
  const key = `groupMsg.${name}`;
  pushMessage(ctx, {
    kind: 'news',
    titleKey: `${key}.title`,
    bodyKey: `${key}.${opts.body ?? 'body'}`,
    params,
    people: opts.people,
    vacancies: opts.vacancies,
    important: opts.important ?? false,
  });
  if (opts.news) pushNews(ctx, { key, params, scope: 'local', important: opts.important ?? false });
}

export function registerGroupMessages(ctx: SimContext): void {
  const { world, data, bus } = ctx;
  const mine = (groupId: string): boolean => protagonistGroupId(world) === groupId;
  const groupName = (id: string): string => world.groups[id]?.name ?? '';
  const memberName = (id: string): string => {
    const m = world.members[id];
    return m ? fullName(m) : '';
  };

  bus.on('members:left', ({ memberId, groupId, reason, roles }) => {
    const m = world.members[memberId];
    const group = world.groups[groupId];
    // A split has its own announcement.
    if (!m || !group || memberId === world.protagonistId || !mine(groupId) || reason === 'split') return;
    // Limited roles the protagonist can apply for right now: the seat waits for an answer.
    const vacancies = roles.filter(
      (r) => roleDef(data, r).capacity && applicationBlockers(world, data, r).length === 0,
    );
    for (const r of vacancies) holdSeat(world, data, group, r, data.balance.group.messages.vacancyHoldDays);
    if (vacancies.length === 0 && m.status.respect < data.balance.group.messages.notableRespect) return;
    const [roleId, roleId2] = roles;
    say(
      ctx,
      'memberLeft',
      {
        member: fullName(m),
        group: group.name,
        reason: reason,
        ...(roleId ? { roleId } : {}),
        ...(roleId2 ? { roleId2 } : {}),
      },
      {
        body: roleId2 ? 'bodyRoles' : roleId ? 'bodyRole' : 'body',
        people: [{ id: m.id, name: fullName(m) }],
        vacancies,
        // Stops Continue once, so the offer is seen while it is still open.
        important: vacancies.length > 0,
      },
    );
  });
  bus.on('group:leaderChanged', ({ groupId, from, to, motion }) => {
    if (!mine(groupId) || motion) return;
    say(
      ctx,
      'leaderChanged',
      { group: groupName(groupId), from: memberName(from), leader: memberName(to) },
      { important: true, news: true },
    );
  });
  bus.on('group:roleFilled', ({ groupId, roleId, memberId }) => {
    if (!mine(groupId) || memberId === world.protagonistId) return;
    const level = data.content.roles.roles.find((r) => r.id === roleId)?.level ?? 0;
    if (level < data.balance.group.messages.notableLevel) return;
    say(ctx, 'roleFilled', { group: groupName(groupId), member: memberName(memberId), roleId });
  });
  bus.on('group:split', ({ fromGroupId, toGroupId }) => {
    say(
      ctx,
      'split',
      { group: groupName(fromGroupId), newGroup: groupName(toGroupId) },
      { important: mine(fromGroupId), news: true },
    );
  });
  bus.on('group:founded', ({ groupId, splitFrom }) => {
    if (splitFrom !== null) return;
    say(ctx, 'founded', { group: groupName(groupId) }, { news: true });
  });
  bus.on('group:dissolved', ({ groupId, mergedInto, quiet }) => {
    // A merger has its own message (sim/curva/news.ts).
    if (mergedInto || quiet) return;
    say(ctx, 'dissolved', { group: groupName(groupId) }, { important: mine(groupId), news: true });
  });
  bus.on('curva:hegemonyChanged', ({ clubId, from, to }) => {
    if (clubId !== world.followedClubId || !to || !from) return;
    say(ctx, 'hegemony', { group: groupName(to), previous: groupName(from) }, { important: true, news: true });
  });
  bus.on('members:retired', ({ memberId, historic }) => {
    const m = world.members[memberId];
    if (!historic || !m || memberId === world.protagonistId) return;
    say(ctx, 'historicFigure', { member: fullName(m), group: groupName(m.groupId ?? '') });
  });
}
