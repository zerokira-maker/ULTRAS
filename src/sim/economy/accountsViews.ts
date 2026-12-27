/**
 * View model of the accounts of our group (sez. 21): the clues anybody can read in the books, the last check, who is
 * giving money back, and what the protagonist can do. It never tells that somebody is stealing. Rules in accounts.ts.
 */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { VoiceLevel } from '@/data/schemas/accountsBalance';
import type { CheckOutcome, Group } from '@/sim/group/types';
import { fullName } from '@/sim/members/people';
import { accountsErrorKey, checkBlock, checkRunner, ownCashBox, ownRestsUntil, ownShortfall, returnBlock, spentLately, takeBlock, treasurerOf, voiceLevel } from './accounts';

export interface AccountsView {
  /** null = nobody. */
  treasurer: { id: string; name: string } | null;
  /** Euro that went out without a receipt, and in all, in the last `months` months. */
  noReceipt: number;
  spent: number;
  months: number;
  voices: VoiceLevel;
  lastCheck: { on: GameDate; noReceipt: number; outcome: CheckOutcome } | null;
  /** Day of the answer of the check going on. */
  dueOn: GameDate | null;
  /** Can the protagonist order a check at all? */
  access: 'checker' | 'treasurer' | null;
  /** Why not now, null = he can. */
  blockedKey: string | null;
  repaying: { id: string; name: string; left: number }[];
  /** The protagonist is the treasurer. */
  own: {
    taken: number;
    steps: { amount: number; blockedKey: string | null }[];
    restsUntil: GameDate | null;
    returnBlockedKey: string | null;
  } | null;
}

const keyOf = (e: Parameters<typeof accountsErrorKey>[0] | null): string | null => (e ? accountsErrorKey(e) : null);

export function getAccountsView(world: World, data: GameData, group: Group): AccountsView {
  const { check, lastCheck, repaying } = group.accounts;
  const runner = checkRunner(world, data);
  const mine = ownCashBox(world)?.id === group.id;
  const treasurer = treasurerOf(world, group);
  return {
    treasurer: treasurer ? { id: treasurer.id, name: fullName(treasurer) } : null,
    ...spentLately(world, data, group),
    months: data.balance.accounts.check.months,
    voices: voiceLevel(data, group),
    lastCheck: lastCheck && { on: lastCheck.on, noReceipt: lastCheck.noReceipt, outcome: lastCheck.outcome },
    dueOn: check?.dueOn ?? null,
    access: mine ? 'treasurer' : typeof runner === 'string' ? null : 'checker',
    blockedKey: typeof runner === 'string' ? accountsErrorKey(runner) : keyOf(checkBlock(world, data, group)),
    repaying: repaying.map(({ memberId, name, left }) => ({ id: memberId, name, left: Math.round(left) })),
    own: mine
      ? {
          taken: Math.round(ownShortfall(world, group)?.amount ?? 0),
          steps: data.balance.accounts.own.steps.map((amount) => ({ amount, blockedKey: keyOf(takeBlock(world, data, group, amount)) })),
          restsUntil: ownRestsUntil(world, data, group),
          returnBlockedKey: keyOf(returnBlock(world, group)),
        }
      : null,
  };
}
