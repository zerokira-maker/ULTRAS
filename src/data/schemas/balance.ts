import { z } from 'zod';
import { INTERRUPT_REASONS } from '@/core/interrupts';
import { gameDateSchema, idSchema } from './common';
import { footballBalanceSchema } from './footballBalance';
import { groupBalanceSchema } from './groupBalance';
import { supportBalanceSchema } from './supportBalance';
import { chronicleBalanceSchema } from './chronicleBalance';
import { matchdayBalanceSchema } from './matchdayBalance';
import { powersBalanceSchema } from './powersBalance';
import { itemsBalanceSchema } from './itemsBalance';
import { hqBalanceSchema } from './hqBalance';
import { equipmentBalanceSchema } from './equipmentBalance';
import { accountsBalanceSchema } from './accountsBalance';
import { politicsBalanceSchema } from './politicsBalance';
import { goalsBalanceSchema } from './goalsBalance';
import { honourBalanceSchema } from './honourBalance';
import { venturesBalanceSchema } from './venturesBalance';
import { movementBalanceSchema } from './movementBalance';
import { bannedBalanceSchema } from './bannedBalance';
import { solidarityBalanceSchema } from './solidarityBalance';
import { dealingsBalanceSchema } from './dealingsBalance';
import { purseBalanceSchema } from './purseBalance';
import { merchBalanceSchema } from './merchBalance';
import { clashesBalanceSchema } from './clashesBalance';
import { justiceBalanceSchema } from './justiceBalance';
import { lawBalanceSchema } from './lawBalance';
import { rivalsBalanceSchema } from './rivalsBalance';
import { bannersBalanceSchema } from './bannersBalance';
import { curvaBalanceSchema } from './curvaBalance';
import { clubBalanceSchema } from './clubBalance';
import { mediaBalanceSchema } from './mediaBalance';
import { tripsBalanceSchema } from './tripsBalance';
import { weatherBalanceSchema } from './weatherBalance';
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
  /** Treasury of the followed curva's groups at the start of a new game (euro). Group.treasury. */
  startingTreasury: z.number().int().min(0),
  /** Group.legalFund (cassa legale, sez. 21) at the start of a new game. */
  startingLegalFund: z.number().int().min(0),
  /** Months of the group's books kept (Group.ledger): the whole season in progress, at least. */
  ledgerMonths: z.number().int().min(12),
  /** Seasons of the group's books kept, totals only (Group.ledgerSeasons). */
  ledgerSeasons: z.number().int().min(1),
  /** Months in the forecast of the economy screen, this one included (sim/economy/forecast.ts). */
  forecastMonths: z.number().int().min(1),
  /**
   * Basic group cash (sez. 21), monthly per active detailed group (sim/economy/groupFinance.ts):
   *   income  = duesPerMember * collection * size            (quote)
   *           + bar[hq] * size                                (bar della sede)
   *           + cardFee * size * cardShares[month]             (tesseramenti)
   *   expense = rent[hq] + materialPerMember * size           (affitto, materiale di consumo)
   * legalFundShare of the dues goes to the legal fund instead of the treasury. The
   * treasury never goes below zero: the rent not paid is owed (hqBalance.ts), the material is
   * simply not bought. That is paint, cloth, tape, leaflets; flags, drums and megaphones are bought one by one
   * (equipmentBalance.ts). cardShares:
   * month (1-12) -> share of the yearly card fee collected at that month end.
   */
  group: z.object({
    duesPerMember: z.number().min(0),
    collection: z.number().min(0).max(1),
    cardFee: z.number().min(0),
    cardShares: z
      .record(z.string().regex(/^([1-9]|1[0-2])$/), z.number().min(0).max(1))
      .refine((s) => Math.abs(Object.values(s).reduce((a, b) => a + b, 0) - 1) < 1e-6, 'cardShares must add up to 1'),
    legalFundShare: z.number().min(0).max(1),
    materialPerMember: z.number().min(0),
    rent: z.object({
      none: z.number().min(0),
      garage: z.number().min(0),
      small: z.number().min(0),
      full: z.number().min(0),
    }),
    bar: z.object({
      none: z.number().min(0),
      garage: z.number().min(0),
      small: z.number().min(0),
      full: z.number().min(0),
    }),
  }),
  /**
   * What a group spends by choice when the protagonist does not lead it (sim/economy/spending.ts):
   *   rent aside = rentMonths * monthly rent of the hq   (never touched, not even for a trip)
   *   reserve    = rent aside + base + perPerson * size  (never touched for a choreography)
   *   budget     = treasury - reserve
   * Choreography of a home match, at most one per calendar month and group:
   *   chance      of preparing one, per match (pure lot)
   *   candidates  = not illegal, not in `exclude`, people <= size, cost <= budget,
   *                 cost >= minShare * the highest cost among them; one is drawn
   *   newsFrom    cost from which the choreography of another group is in the news (euro)
   *   exclude     choreographies made for a special day: nobody does them on any Sunday
   */
  spending: z.object({
    reserve: z.object({ rentMonths: z.number().min(0), base: z.number().min(0), perPerson: z.number().min(0) }),
    choreography: z.object({
      chance: z.number().min(0).max(1),
      minShare: z.number().min(0).max(1),
      newsFrom: z.number().min(0),
      exclude: z.array(idSchema),
    }),
  }),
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
  group: groupBalanceSchema,
  support: supportBalanceSchema,
  chronicle: chronicleBalanceSchema,
  matchday: matchdayBalanceSchema,
  powers: powersBalanceSchema,
  items: itemsBalanceSchema,
  hq: hqBalanceSchema,
  equipment: equipmentBalanceSchema,
  merch: merchBalanceSchema,
  accounts: accountsBalanceSchema,
  purse: purseBalanceSchema,
  honour: honourBalanceSchema,
  movement: movementBalanceSchema,
  ventures: venturesBalanceSchema,
  banned: bannedBalanceSchema,
  solidarity: solidarityBalanceSchema,
  dealings: dealingsBalanceSchema,
  clashes: clashesBalanceSchema,
  justice: justiceBalanceSchema,
  law: lawBalanceSchema,
  rivals: rivalsBalanceSchema,
  banners: bannersBalanceSchema,
  curva: curvaBalanceSchema,
  club: clubBalanceSchema,
  media: mediaBalanceSchema,
  trips: tripsBalanceSchema,
  politics: politicsBalanceSchema,
  goals: goalsBalanceSchema,
  weather: weatherBalanceSchema,
});

export type TimeBalance = z.infer<typeof timeBalanceSchema>;
export type EconomyBalance = z.infer<typeof economyBalanceSchema>;
export type InboxBalance = z.infer<typeof inboxBalanceSchema>;
export type Balance = z.infer<typeof balanceSchema>;
export type { FootballBalance } from './footballBalance';
export type { GroupBalance } from './groupBalance';
export type { SupportBalance } from './supportBalance';
export type { ChronicleBalance } from './chronicleBalance';
export type { MatchdayBalance } from './matchdayBalance';
export type { ItemsBalance } from './itemsBalance';
export type { HqBalance } from './hqBalance';
export type { EquipmentBalance } from './equipmentBalance';
export type { MerchBalance } from './merchBalance';
export type { AccountsBalance } from './accountsBalance';
export type { PurseBalance } from './purseBalance';
export type { HonourBalance } from './honourBalance';
export type { VenturesBalance } from './venturesBalance';
export type { MovementBalance } from './movementBalance';
export type { BannedBalance } from './bannedBalance';
export type { SolidarityBalance } from './solidarityBalance';
export type { DealingsBalance } from './dealingsBalance';
export type { ClashesBalance } from './clashesBalance';
export type { JusticeBalance } from './justiceBalance';
export type { LawBalance } from './lawBalance';
export type { RivalsBalance } from './rivalsBalance';
export type { CurvaBalance } from './curvaBalance';
export type { ClubBalance } from './clubBalance';
export type { MediaBalance } from './mediaBalance';
export type { TripsBalance } from './tripsBalance';
export type {
  CareerBalance,
  EventsBalance,
  IdeologyBalance,
  MembersBalance,
  Occupation,
  StandPosition,
  TextBalance,
} from './peopleBalance';
