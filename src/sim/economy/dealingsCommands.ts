/**
 * Money from outside the curva: what the accounts tab shows and the command to close with it.
 *
 *   { type: 'leaveDealings' }   the leader: always possible, whatever there is in the cash
 *
 * Errors: error.dealings.<DEALINGS_ERRORS>.
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { GameDate } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { DealingKind, TieWord } from '@/data/schemas/dealingsBalance';
import { activeGroup, protagonistGroupId, protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { brokerOf, dealsOn, exitCost, isFrozen, knowsOfDeals, monthlyIncome, tieWord } from './dealings';
import { leaveDeals, sayDeals } from './dealingsMoves';

export const DEALINGS_ERRORS = ['none', 'leaderOnly'] as const;
export const dealingsErrorKey = (e: (typeof DEALINGS_ERRORS)[number]): string => ['error', 'dealings', e].join('.');

export interface DealingsView {
  broker: string;
  deals: { kind: DealingKind; since: GameDate }[];
  /** Euro a month, all together. */
  monthly: number;
  /** Nothing comes in up to this day. */
  frozenUntil: GameDate | null;
  tie: TieWord;
  exitCost: number;
  /** What the cash box does not have of it. */
  missing: number;
  leaveBlockedKey: string | null;
}

/** Null: nothing in force, or he does not see it. */
export function getDealingsView(world: World, data: GameData, group: Group): DealingsView | null {
  const s = group.dealings;
  if (!s || !dealsOn(group) || !knowsOfDeals(world, data, group)) return null;
  const cost = exitCost(world, data, group);
  return {
    broker: brokerOf(world, data, group),
    deals: s.deals.map(({ kind, since }) => ({ kind, since })),
    monthly: monthlyIncome(group),
    frozenUntil: isFrozen(group, world.date) ? s.frozenUntil : null,
    tie: tieWord(data, s.dependence),
    exitCost: cost,
    missing: Math.max(0, Math.ceil(cost - group.treasury)),
    leaveBlockedKey: protagonistLeads(world, data, group.id) ? null : dealingsErrorKey('leaderOnly'),
  };
}

export const leaveDealingsSchema = z.object({ type: z.literal('leaveDealings') });
export const DEALINGS_COMMAND_SCHEMAS = [leaveDealingsSchema] as const;

export const DEALINGS_COMMAND_HANDLERS = {
  leaveDealings(ctx: SimContext): CommandResult {
    const { world, data } = ctx;
    const group = activeGroup(world, protagonistGroupId(world));
    if (!group || !dealsOn(group)) return { ok: false, errorKey: dealingsErrorKey('none') };
    if (!protagonistLeads(world, data, group.id)) return { ok: false, errorKey: dealingsErrorKey('leaderOnly') };
    const broker = brokerOf(world, data, group);
    const out = leaveDeals(ctx, group)!;
    sayDeals(ctx, group, out.missing > 0 ? 'leftShort' : 'left', { broker, paid: Math.round(out.paid), missing: Math.round(out.missing) });
    return { ok: true };
  },
};
