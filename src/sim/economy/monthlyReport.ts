/**
 * Example system (M0): at the end of each month it sends the treasury report to
 * the inbox as an important message, which interrupts Continue.
 *
 * Template for every system: a stateless object, hooks that read/write ctx.world,
 * text only through i18n keys + params, registration in src/core/systemOrder.ts.
 * M3: the treasury is Group.treasury of the protagonist's (affiliated) group.
 * The whole books are in the economy screen (sim/economy/views.ts).
 */
import { pushMessage } from '@/core/inbox';
import { month, year } from '@/core/date';
import type { SimSystem } from '@/core/system';
import { protagonistGroupId, protagonistTreasury } from '@/sim/group/queries';
import { applyGroupFinance } from './groupFinance';
import { CASH_KINDS, type CashKind } from './ledger';

export const monthlyReportSystem: SimSystem = {
  id: 'economy.monthlyReport',
  onMonthEnd(ctx) {
    const { world, data } = ctx;
    applyGroupFinance(world, data, month(world.date));
    // Everything that moved the cash this month (trips, legal costs, events...), not only the fixed lines.
    const gid = protagonistGroupId(world);
    const entry = gid ? world.groups[gid]?.ledger.at(-1) : undefined;
    const lines = entry && entry.month === world.date.slice(0, 7) ? entry.lines : {};
    const net = {} as Record<CashKind, number>;
    for (const kind of CASH_KINDS) net[kind] = Math.round(lines[kind] ?? 0);
    const signed = (amount: number): string => (amount > 0 ? `+${amount}` : String(amount));
    const sum = (sign: 1 | -1): number =>
      CASH_KINDS.reduce((total, kind) => total + Math.max(0, sign * net[kind]), 0);
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.monthlyReport.title',
      // A group that joined ours this month brought its cash (sim/curva/lifecycle.ts), somebody gave back what he had
      // taken (accountsMoves.ts), money came or went outside the curva (dealingsMoves.ts): a line of its own for each.
      bodyKey: `inbox.monthlyReport.detail${net.merger ? 'Merger' : ''}${net.repaid ? 'Repaid' : ''}${net.dealingsIn || net.dealingsOut ? 'Dealings' : ''}`,
      params: {
        month: month(world.date),
        year: year(world.date),
        treasury: Math.round(protagonistTreasury(world)),
        income: sum(1),
        expenses: sum(-1),
        dues: net.dues,
        cards: net.cards,
        bar: net.bar,
        rent: -net.rent,
        material: -net.material,
        noReceipt: -net.noReceipt,
        equipment: -net.equipment,
        trips: -net.trips,
        // What goes to the legal fund is for the same costs, paid ahead.
        legal: -(net.legal + net.legalFund),
        choreography: -net.choreography,
        // For its own people with a DASPO and for who is outside the curva.
        aid: -(net.banned + net.solidarity),
        merch: signed(net.merchIn + net.merchOut),
        // With what the protagonist put in out of his pocket.
        fundraising: signed(net.fundraising + net.party + net.given),
        events: signed(net.eventsIn + net.eventsOut),
        merger: net.merger,
        repaid: net.repaid,
        dealings: signed(net.dealingsIn + net.dealingsOut),
      },
      important: true,
    });
  },
};
