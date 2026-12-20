/**
 * Inbox messages and news for the group bus events (subscribed in groupSystem.init).
 * Only what concerns the protagonist's group or the followed curva is reported. Texts:
 * i18n groupMsg.<name>.title / .body, params are proper nouns only.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { pushNews } from '@/sim/media/news';
import { fullName } from '@/sim/members/people';
import { protagonistGroupId } from './queries';


function say(
  ctx: SimContext,
  name: string,
  params: Record<string, string | number>,
  opts: { important?: boolean; news?: boolean } = {},
): void {
  const key = `groupMsg.${name}`;
  pushMessage(ctx, {
    kind: 'news',
    titleKey: `${key}.title`,
    bodyKey: `${key}.body`,
    params,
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

  bus.on('members:left', ({ memberId, groupId, reason }) => {
    const m = world.members[memberId];
    if (!m || memberId === world.protagonistId || !mine(groupId)) return;
    // Roles are dropped before the event: respect tells who mattered.
    if (m.status.respect < data.balance.group.messages.notableRespect) return;
    say(ctx, 'memberLeft', {
      member: fullName(m),
      group: groupName(groupId),
      reason: reason,
    });
  });
  bus.on('group:leaderChanged', ({ groupId, from, to }) => {
    if (!mine(groupId)) return;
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
  bus.on('group:dissolved', ({ groupId }) => {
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
