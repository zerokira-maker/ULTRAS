/**
 * Tells the protagonist which cash an action changed (sez. 9.3, 21): the group's
 * or his own. The change is attached to an inbox message (InboxMessage.money),
 * the UI renders it.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { InboxMessage } from '@/core/world';
import { round1 } from '@/sim/football/math';
import { protagonistTreasury } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';

/**
 * Runs `run` and, if it moved money, records the change on the last info message
 * it pushed, else on `fallback`, else on a new message.
 */
export function withCashNotice(ctx: SimContext, fallback: InboxMessage | null, run: () => void): void {
  const { world } = ctx;
  const p = getProtagonist(world);
  const group = protagonistTreasury(world);
  const personal = p.personalMoney;
  const lastId = world.inbox.at(-1)?.id;
  run();
  const change = {
    group: round1(protagonistTreasury(world) - group),
    personal: round1(p.personalMoney - personal),
  };
  if (change.group === 0 && change.personal === 0) return;
  const from = lastId === undefined ? 0 : world.inbox.findIndex((m) => m.id === lastId) + 1;
  const pushed = world.inbox.slice(from).filter((m) => m.kind === 'info' || m.kind === 'news');
  const target =
    pushed.at(-1) ??
    fallback ??
    pushMessage(ctx, { kind: 'info', titleKey: 'inbox.cash.title', bodyKey: 'inbox.cash.body' });
  const before = target.money ?? { group: 0, personal: 0 };
  target.money = { group: round1(before.group + change.group), personal: round1(before.personal + change.personal) };
}
