/**
 * Money that comes to a group of the curva from people outside it (M11): what is in force, what it costs, what can come next.
 * Reads only, no RNG; the moves are in dealingsMoves.ts (the only writer of Group.dealings), the calendar in dealingsSystem.ts.
 * Rules and numbers: src/data/schemas/dealingsBalance.ts. Who they are and how it works is never said.
 *
 *   dealsOn(group)                          at least one kind is in force
 *   nextOffer(world, data, group)           the kind that can be offered today, null = none
 *   monthlyIncome(group)                    what comes in every month, all together
 *   exitCost(world, data, group)            what it takes to close today
 *   favourReady(world, data, group)         they can ask for something again
 *   dealingsCondition(world, data, c)       condition dealings of the events
 *   dealingsParams(world, data, group)      {broker} {offerMonthly} {exitCost}
 *   knowsOfDeals(world, data, group)        the protagonist sees the accounts of it
 */
import { addDays, diffDays, month, year, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { DEALING_KINDS, TIE_WORDS, type DealingKind, type FavourKind, type TieWord } from '@/data/schemas/dealingsBalance';
import type { Condition } from '@/data/schemas/events';
import { lot } from '@/sim/football/math';
import { boardMemberIds, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { groupSize } from './groupFinance';

export interface Deal {
  kind: DealingKind;
  since: GameDate;
  /** Euro a month said on the day of the yes. */
  monthly: number;
}

/** Group.dealings. Absent: nobody ever came, or nobody was ever answered. */
export interface DealingsState {
  /** In force, in the order they came. */
  deals: Deal[];
  /** 0-100. Never shown as a number. */
  dependence: number;
  /** Surname of who comes, the same while anything is in force or still to be settled. */
  broker: string | null;
  /** No offer up to this day, included. */
  quietUntil: GameDate | null;
  /** No money up to this day, included. */
  frozenUntil: GameDate | null;
  /** 0-1: chance that something happens to the group at the next month end. */
  pressure: number;
  /** How much the protagonist has worked on the leader. */
  doubts: number;
  /** What the protagonist has been asked and has not answered yet. */
  asked: FavourKind | null;
  favourOn: GameDate | null;
  doorOn: GameDate | null;
  inquiryOn: GameDate | null;
  leftOn: GameDate | null;
  /** The protagonist, as leader, has been told of what was already there. */
  told: boolean;
}

export const dealsOn = (group: Pick<Group, 'dealings'> | null | undefined): boolean => (group?.dealings?.deals.length ?? 0) > 0;

const over = (until: GameDate | null | undefined, today: GameDate): boolean => !until || today > until;
const past = (on: GameDate | null | undefined, gap: number, today: GameDate): boolean => !on || diffDays(on, today) >= gap;

export function nextOffer(world: World, data: GameData, group: Group): DealingKind | null {
  const cfg = data.balance.dealings;
  const s = group.dealings;
  if (groupSize(group) < cfg.minPeople || group.stats.respect < cfg.minRespect || !over(s?.quietUntil, world.date)) return null;
  const kind = DEALING_KINDS.find((k) => !s?.deals.some((d) => d.kind === k));
  if (!kind) return null;
  const last = s?.deals.at(-1);
  const { days, dependence } = cfg.kinds[kind].after;
  return !last || (diffDays(last.since, world.date) >= days && (s?.dependence ?? 0) >= dependence) ? kind : null;
}

/** What they would put on the table today for this kind. */
export function offerFor(data: GameData, group: Group, kind: DealingKind): number {
  const { income, kinds } = data.balance.dealings;
  const raw = Math.round((kinds[kind].perPerson * groupSize(group)) / income.step) * income.step;
  return Math.min(kinds[kind].max, Math.max(income.min, raw));
}

export const monthlyIncome = (group: Group): number => (group.dealings?.deals ?? []).reduce((sum, d) => sum + d.monthly, 0);

/** Nothing comes in on this day: they are angry, or it is not the time. */
export const isFrozen = (group: Group, on: GameDate): boolean => !over(group.dealings?.frozenUntil, on);

export function exitCost(world: World, data: GameData, group: Group): number {
  const s = group.dealings;
  const first = s?.deals[0];
  if (!s || !first) return 0;
  const { base, dependence, month: perMonth, monthsMax } = data.balance.dealings.exit;
  const months = (year(world.date) - year(first.since)) * 12 + month(world.date) - month(first.since);
  return Math.round((base + dependence * s.dependence + perMonth * Math.min(monthsMax, months)) / 10) * 10;
}

export const favourReady = (world: World, data: GameData, group: Group): boolean =>
  dealsOn(group) && !group.dealings!.asked && past(group.dealings!.favourOn, data.balance.dealings.favour.gapDays, world.date);

export const doorReady = (world: World, data: GameData, group: Group): boolean =>
  dealsOn(group) && group.dealings!.dependence >= data.balance.dealings.door.min && past(group.dealings!.doorOn, data.balance.dealings.door.gapDays, world.date);

export const inquiryReady = (world: World, data: GameData, group: Group): boolean =>
  dealsOn(group) && past(group.dealings!.inquiryOn, data.balance.dealings.inquiry.gapDays, world.date);

/** The heaviest of what is in force: what honour and talk go by. */
export const heaviest = (data: GameData, group: Group): number =>
  Math.max(0, ...(group.dealings?.deals ?? []).map((d) => data.balance.dealings.kinds[d.kind].weight));

export function tieWord(data: GameData, dependence: number): TieWord {
  const i = data.balance.dealings.words.findIndex((max) => dependence <= max);
  return TIE_WORDS[i < 0 ? TIE_WORDS.length - 1 : i]!;
}

/** A surname of the generated ones: the same from the first offer until the group is out, then somebody else. */
export function brokerOf(world: World, data: GameData, group: Group): string {
  const s = group.dealings;
  if (s?.broker && (dealsOn(group) || s.pressure > 0)) return s.broker;
  const { family } = data.names.it.find((p) => p.nationality === 'IT') ?? data.names.it[0]!;
  return family[Math.floor(lot(world.seed, s?.leftOn ?? 'first', lotKey('dealings', 'broker'), group.id) * family.length)]!;
}

/** {offerMonthly}: of what can be offered today, or else of all that is in force. */
export function dealingsParams(world: World, data: GameData, group: Group): TextParams {
  const offered = nextOffer(world, data, group);
  if (!offered && !dealsOn(group)) return {};
  return {
    broker: brokerOf(world, data, group),
    offerMonthly: offered ? offerFor(data, group, offered) : monthlyIncome(group),
    exitCost: exitCost(world, data, group),
  };
}

export function dealingsCondition(world: World, data: GameData, group: Group | null, c: Extract<Condition, { type: 'dealings' }>): boolean {
  if (!group) return false;
  const s = group.dealings;
  const on = dealsOn(group);
  if (c.on !== undefined && c.on !== on) return false;
  if (c.kinds && !c.kinds.some((k) => s?.deals.some((d) => d.kind === k))) return false;
  if ((c.min !== undefined || c.max !== undefined) && !(on && s!.dependence >= (c.min ?? 0) && s!.dependence <= (c.max ?? 100))) return false;
  if (c.offer && nextOffer(world, data, group) !== c.offer) return false;
  if (c.favourDue && !favourReady(world, data, group)) return false;
  return c.leftWithin === undefined || (!!s?.leftOn && diffDays(s.leftOn, world.date) <= c.leftWithin);
}

/** Who leads it, his deputy, the board and the treasurer see it in the accounts. */
export function knowsOfDeals(world: World, data: GameData, group: Group): boolean {
  const id = world.protagonistId;
  return protagonistGroupId(world) === group.id && (boardMemberIds(world, data, group).includes(id) || (group.roles[ROLE.treasurer]?.includes(id) ?? false));
}

export const until = (world: World, days: number): GameDate => addDays(world.date, days);
