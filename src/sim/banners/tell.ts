/**
 * What is told of the other fanbases: only what has happened in the simulation.
 * A theft is news for everybody; the rest only when it is about a fanbase twinned with ours.
 * A pezza or a group of the twins also goes to the inbox, without stopping Continue.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { TextParams } from '@/core/world';
import { clubDef } from '@/sim/football/defs';
import { pushNews } from '@/sim/media/news';
import { pairIds } from '@/sim/members/relations';
import { twinnedClubs } from '@/sim/rivals/relations';
import type { BannerTheft } from './types';

/** Keys without their last part (.title, .body): pushNews adds it. */
const NEWS = ['news'].join('');

const isTwin = (ctx: SimContext, clubId: string): boolean => twinnedClubs(ctx.world, ctx.world.followedClubId).includes(clubId);

function toInbox(ctx: SimContext, what: string, params: TextParams): void {
  pushMessage(ctx, { kind: 'info', titleKey: `bannerMsg.${what}.title`, bodyKey: `bannerMsg.${what}.body`, params, important: false });
}

export function tellTheft(ctx: SimContext, t: BannerTheft, params: TextParams): void {
  pushNews(ctx, { key: `${NEWS}.banners.theft`, params, scope: 'national', important: true, clubIds: [t.byClubId, t.fromClubId] });
  if (isTwin(ctx, t.fromClubId)) toInbox(ctx, 'twinRobbed', params);
  else if (isTwin(ctx, t.byClubId)) toInbox(ctx, 'twinTook', params);
}

export function tellBorn(ctx: SimContext, clubId: string, group: string): void {
  if (!isTwin(ctx, clubId)) return;
  pushNews(ctx, { key: `${NEWS}.banners.born`, params: { group, club: clubDef(ctx.data, clubId).name }, scope: 'national', clubIds: [clubId] });
}

export function tellMerged(ctx: SimContext, clubId: string, group: string, into: string): void {
  if (!isTwin(ctx, clubId)) return;
  const params = { group, into, club: clubDef(ctx.data, clubId).name };
  pushNews(ctx, { key: `${NEWS}.banners.merged`, params, scope: 'national', clubIds: [clubId] });
  toInbox(ctx, 'twinMerged', params);
}

/** Trouble of the month between a fanbase twinned with ours and a rival of theirs. */
export function tellIncidents(ctx: SimContext, pairs: readonly string[]): void {
  for (const key of pairs) {
    const [a, b] = pairIds(key);
    const [club, other] = isTwin(ctx, a) ? [a, b] : [b, a];
    if (!isTwin(ctx, club)) continue;
    const name = (id: string): string => clubDef(ctx.data, id).name;
    pushNews(ctx, { key: `${NEWS}.rivals.incident`, params: { club: name(club), other: name(other) }, scope: 'national', clubIds: [club, other] });
  }
}
