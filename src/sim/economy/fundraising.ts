/**
 * Collections among the members and parties of a group (sez. 21): what they can bring, when they can be held and
 * why not (error.fundraising.<key>). Formulas: header of src/data/schemas/merchBalance.ts, the same for every group
 * of the curva. Pure reads, no RNG: fundraisingMoves.ts acts on them, merchViews.ts shows them.
 */
import { addDays, diffDays, weekday, type GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { clamp } from '@/sim/football/math';
import { moneyFor } from '@/sim/group/equipment';
import { rentOf } from '@/sim/group/hq';
import { groupLeaderId, groupRunBy, protagonistLeads } from '@/sim/group/queries';
import type { Fundraising, Group } from '@/sim/group/types';
import type { Member } from '@/sim/members/types';
import { groupSize } from './groupFinance';

export type Fundraiser = 'collection' | 'party';

export const FUNDRAISING_ERRORS = ['notMember', 'roleCollection', 'roleParty', 'tooSoon', 'planned', 'noMoney', 'rentAside'] as const;
export type FundraisingError = (typeof FUNDRAISING_ERRORS)[number];
export const fundraisingErrorKey = (e: FundraisingError): string => `error.fundraising.${e}`;

/** Who sees to it besides the leader, and what he has to be good at. */
const RUN_BY = { collection: ROLE.treasurer, party: ROLE.hqManager } as const;
const SKILLS = { collection: ['charisma', 'sociability'], party: ['organization', 'sociability'] } as const;

const AVERAGE_ATTRIBUTE = 10;
/** Nobody gives, or comes, twice. */
const MOST = 1;

export const newFundraising = (): Fundraising => ({ collectionOn: null, partyOn: null, partyFlop: false, party: null });

const runnerOf = (world: World, group: Group, what: Fundraiser): Member | undefined =>
  world.members[group.roles[RUN_BY[what]]?.[0] ?? groupLeaderId(group) ?? ''];

/** Share of the group that gives, or comes: the most likely one, how far it can be from it, and the least there always is. */
export interface Response {
  mean: number;
  spread: number;
  least: number;
}

export function response(world: World, data: GameData, group: Group, what: Fundraiser): Response {
  const cfg = data.balance.merch[what];
  const a = runnerOf(world, group, what)?.attributes;
  const skill = a ? SKILLS[what].reduce((sum, key) => sum + a[key], 0) / SKILLS[what].length : AVERAGE_ATTRIBUTE;
  const mean =
    cfg.base + (cfg.cohesion * group.stats.cohesion) / 100 + (cfg.skill * (skill - AVERAGE_ATTRIBUTE)) / AVERAGE_ATTRIBUTE;
  return { mean, spread: cfg.spread, least: cfg.least };
}

/** `luck` 0-1, 0.5 = as expected. */
export const shareOf = ({ mean, spread, least }: Response, luck: number, boost = 0): number =>
  clamp(mean + boost + spread * (2 * luck - 1), least, MOST);

export const raisedWith = (data: GameData, group: Group, share: number): number =>
  Math.round(groupSize(group) * data.balance.merch.collection.perHead * share);
export const guestsWith = (group: Group, share: number): number => Math.round(groupSize(group) * share);

export const takingsWith = (data: GameData, group: Group, share: number): number => guestsWith(group, share) * data.balance.merch.party.spend;

export const hasRoomForParty = (data: GameData, group: Pick<Group, 'hq'>): boolean =>
  !!group.hq && data.balance.merch.party.placeLevels.includes(group.hq.level);

export function partyCost(data: GameData, group: Group): number {
  const { fixed, perHead, hall } = data.balance.merch.party;
  return Math.round(fixed + perHead * groupSize(group) + (hasRoomForParty(data, group) ? 0 : hall));
}

/** First of the evenings for a party without a match of ours, once it can be ready. */
export function partyDate(world: World, data: GameData): GameDate {
  const { prepDays, weekdays } = data.balance.merch.party;
  const first = addDays(world.date, prepDays);
  const busy = new Set(world.agenda.flatMap((e) => (e.kind === 'match' && e.date >= first ? [e.date] : [])));
  for (let day = first, i = 0; i < 60; day = addDays(day, 1), i++) if (weekdays.includes(weekday(day)) && !busy.has(day)) return day;
  return first;
}

const lastOf = (group: Group, what: Fundraiser): GameDate | null =>
  what === 'collection' ? group.fundraising.collectionOn : group.fundraising.partyOn;

/** First day another one can be held, null = now. */
export function restingUntil(world: World, data: GameData, group: Group, what: Fundraiser): GameDate | null {
  const last = lastOf(group, what);
  const { restDays } = data.balance.merch[what];
  return last && diffDays(last, world.date) < restDays ? addDays(last, restDays) : null;
}

export function fundraisingBlock(world: World, data: GameData, group: Group, what: Fundraiser, alone: boolean): FundraisingError | null {
  if (what === 'party' && group.fundraising.party) return 'planned';
  if (restingUntil(world, data, group, what)) return 'tooSoon';
  if (what === 'collection') return null;
  const cost = partyCost(data, group);
  if (group.treasury < cost) return 'noMoney';
  return moneyFor(data, group, alone) < cost ? 'rentAside' : null;
}

/** The protagonist's group and whether he decides alone or for his leader; else why it is not up to him. */
export function fundraisingRunner(world: World, data: GameData, what: Fundraiser): { group: Group; alone: boolean } | FundraisingError {
  const group = groupRunBy(world, data, [RUN_BY[what]]);
  if (group === 'role') return what === 'collection' ? 'roleCollection' : 'roleParty';
  return typeof group === 'string' ? group : { group, alone: protagonistLeads(world, data, group.id) };
}

export function protagonistRaises(world: World, data: GameData, group: Group, what: Fundraiser): boolean {
  const runner = fundraisingRunner(world, data, what);
  return typeof runner !== 'string' && runner.group.id === group.id;
}

/** Would a sensible leader pass the hat round now? */
export function needsMoney(data: GameData, group: Group): boolean {
  const { needMonths, needCash } = data.balance.merch.collection;
  if (!group.hq) return group.treasury < needCash;
  return group.hq.owed > 0 || group.treasury < needMonths * rentOf(data, group.hq.level);
}
