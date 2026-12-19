import { z } from 'zod';
import { INTERRUPT_REASONS } from '@/core/interrupts';
import { gameDateSchema } from './common';
import { footballBalanceSchema } from './footballBalance';
import {
  careerBalanceSchema,
  eventsBalanceSchema,
  ideologyBalanceSchema,
  membersBalanceSchema,
  textBalanceSchema,
} from './peopleBalance';

/**
 * One schema per file in src/data/balance/. To add a balance file:
 * 1. create src/data/balance/<name>.json
 * 2. add `<name>BalanceSchema` here and a key in `balanceSchema`
 * 3. import the JSON in src/data/index.ts (rawGameData.balance)
 */

export const autosaveFrequencySchema = z.enum(['off', 'weekly', 'monthly']);
export type AutosaveFrequency = z.infer<typeof autosaveFrequencySchema>;

export const timeBalanceSchema = z
  .object({
    /** First day of a new game. Must be a season start day. */
    startDate: gameDateSchema,
    /** Day/month on which a season starts; the season ends the day before. */
    seasonStart: z.object({
      month: z.number().int().min(1).max(12),
      day: z.number().int().min(1).max(28),
    }),
    /** Weekday that closes the week (0 = Sunday). onWeekEnd runs at the end of it. */
    weekEndsOn: z.number().int().min(0).max(6),
    continue: z.object({
      /** Safety cap: max days a single Continue can advance. */
      maxDays: z.number().int().min(1).max(366),
      defaultInterrupts: z.record(z.enum(INTERRUPT_REASONS), z.boolean()),
    }),
    autosave: z.object({
      defaultFrequency: autosaveFrequencySchema,
    }),
  })
  .superRefine((t, ctx) => {
    const [, m, d] = t.startDate.split('-').map(Number);
    if (m !== t.seasonStart.month || d !== t.seasonStart.day) {
      ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'startDate must fall on seasonStart' });
    }
  });

export const economyBalanceSchema = z.object({
  /** Group treasury at the start of a new game (euro). */
  startingTreasury: z.number().int().min(0),
});

export const inboxBalanceSchema = z.object({
  /** Oldest read, non-decision messages are pruned beyond this size. */
  maxMessages: z.number().int().min(20),
});

export const balanceSchema = z.object({
  time: timeBalanceSchema,
  economy: economyBalanceSchema,
  inbox: inboxBalanceSchema,
  football: footballBalanceSchema,
  career: careerBalanceSchema,
  members: membersBalanceSchema,
  events: eventsBalanceSchema,
  text: textBalanceSchema,
  ideology: ideologyBalanceSchema,
});

export type TimeBalance = z.infer<typeof timeBalanceSchema>;
export type EconomyBalance = z.infer<typeof economyBalanceSchema>;
export type InboxBalance = z.infer<typeof inboxBalanceSchema>;
export type Balance = z.infer<typeof balanceSchema>;
export type { FootballBalance } from './footballBalance';
export type {
  CareerBalance,
  EventsBalance,
  IdeologyBalance,
  MembersBalance,
  Occupation,
  StandPosition,
  TextBalance,
} from './peopleBalance';
