/** What events see and do about the accounts of the protagonist's group (condition and effect `accounts`, text params). */
import type { SimContext } from '@/core/system';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, Effect } from '@/data/schemas/events';
import { protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { checkBlock, checkRunner, ownCashBox, ownShortfall, spentLately, takeBlock, treasurerOf } from './accounts';
import { answerForSelf, moveVoices, scare, settle, startCheck, takeOwn } from './accountsMoves';

type AccountsCondition = Extract<Condition, { type: 'accounts' }>;
type AccountsEffect = Extract<Effect, { type: 'accounts' }>;

const checkable = (world: World, data: GameData, group: Group): boolean =>
  typeof checkRunner(world, data) !== 'string' && checkBlock(world, data, group) === null;

export function accountsCondition({ world, data }: Pick<SimContext, 'world' | 'data'>, group: Group | null, c: AccountsCondition): boolean {
  if (!group) return false;
  const { voices, caught, check } = group.accounts;
  if (c.voices !== undefined && voices < c.voices) return false;
  if (c.noReceipt !== undefined && spentLately(world, data, group).noReceipt < c.noReceipt) return false;
  if (c.checkable !== undefined && checkable(world, data, group) !== c.checkable) return false;
  if (c.checking !== undefined && (check !== null) !== c.checking) return false;
  if (c.own !== undefined && (ownCashBox(world)?.id === group.id) !== c.own) return false;
  if (c.taken !== undefined && (ownShortfall(world, group) !== undefined) !== c.taken) return false;
  if (c.caught !== undefined && (caught === null ? 'nobody' : caught.memberId === world.protagonistId ? 'protagonist' : 'other') !== c.caught) return false;
  if (c.payable && (!caught || getProtagonist(world).personalMoney < caught.amount)) return false;
  return c.takeable === undefined || (ownCashBox(world)?.id === group.id && takeBlock(world, data, group, c.takeable) === null);
}

/** The answer can come days later: it counts for how things are by then. */
export function applyAccountsEffect(ctx: SimContext, group: Group, e: AccountsEffect): void {
  const { world, data } = ctx;
  const { caught } = group.accounts;
  switch (e.op) {
    case 'check':
      if (checkable(world, data, group)) startCheck(ctx, group, world.protagonistId);
      return;
    case 'warn': {
      const treasurer = treasurerOf(world, group);
      if (treasurer) scare(ctx, group, treasurer.id, data.balance.accounts.theft.warnedDays);
      return;
    }
    case 'voices':
      moveVoices(group, e.amount ?? 0);
      return;
    case 'take':
      if (ownCashBox(world)?.id === group.id && takeBlock(world, data, group, e.amount ?? 0) === null) takeOwn(ctx, group, e.amount ?? 0);
      return;
    case 'expel':
    case 'repay':
    case 'silence':
      if (caught && caught.memberId !== world.protagonistId && protagonistLeads(world, data, group.id)) settle(ctx, group, e.op, world.protagonistId);
      return;
    case 'payBack':
    case 'submit':
    case 'deny':
      answerForSelf(ctx, group, e.op);
  }
}

export function accountsParams(world: World, data: GameData, group: Group): TextParams {
  const { noReceipt } = spentLately(world, data, group);
  const { caught } = group.accounts;
  return { ...(noReceipt > 0 && { noReceipt }), ...(caught && { stolen: Math.round(caught.amount) }) };
}
