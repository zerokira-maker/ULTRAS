/**
 * The accounts of a group (sez. 10, 21): how careful its treasurer is, what he can take, who can check on him and why
 * not (error.accounts.<key>). Formulas: header of src/data/schemas/accountsBalance.ts, the same for every group of the
 * curva. Pure reads, no RNG: accountsMoves.ts acts on them, accountsViews.ts shows them.
 */
import { addDays, dayOfMonth, diffDays, month, year, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { VoiceLevel } from '@/data/schemas/accountsBalance';
import { ROLE } from '@/data/schemas/content';
import { clamp, lot } from '@/sim/football/math';
import { rentOf } from '@/sim/group/hq';
import { activeGroup, boardMemberIds, findRoleHolder, groupRunBy } from '@/sim/group/queries';
import type { Accounts, Group, Shortfall } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';
import { sumOf } from './ledger';

export const ACCOUNTS_ERRORS = [
  'notMember',
  'role',
  'own',
  'noTreasurer',
  'checkOpen',
  'waiting',
  'tooSoon',
  'notTreasurer',
  'outOfReach',
  'takenLately',
  'nothingTaken',
  'noMoney',
] as const;
export type AccountsError = (typeof ACCOUNTS_ERRORS)[number];
export const accountsErrorKey = (e: AccountsError): string => `error.accounts.${e}`;

const AVERAGE_PAIR = 20;

export const newAccounts = (): Accounts => ({
  voices: 0,
  taken: [],
  scared: null,
  check: null,
  lastCheck: null,
  caught: null,
  repaying: [],
  covered: [],
  barred: [],
});

export const treasurerOf = (world: World, group: Group): Member | undefined => world.members[group.roles[ROLE.treasurer]?.[0] ?? ''];

/** Share of the material that goes in the books without a receipt. */
export function sloppiness(world: World, data: GameData, group: Group): number {
  const { below, max, nobody } = data.balance.accounts.sloppy;
  const treasurer = treasurerOf(world, group);
  return treasurer ? Math.max(0, (max * (below - treasurer.attributes.organization)) / below) : nobody;
}

/** Of `material` euro, how many. */
export const receiptless = (world: World, data: GameData, group: Group, material: number): number =>
  Math.min(material, Math.round(material * sloppiness(world, data, group)));

/** What the members say more, or less, at a month end. */
export function voicesDrift(world: World, data: GameData, group: Group): number {
  const { decay, mess } = data.balance.accounts.voices;
  const room = Math.max(0, mess.upTo - (group.accounts.voices - decay));
  return Math.min(room, (mess.perMonth * sloppiness(world, data, group)) / data.balance.accounts.sloppy.max) - decay;
}

/** Found out once: never the treasurer of this group again. */
export const isBarred = (group: Group, memberId: string): boolean => group.accounts.barred.includes(memberId);

/** What went out without a receipt, and in all, in the months the check looks at (this one included). */
export function spentLately(world: World, data: GameData, group: Group): { noReceipt: number; spent: number } {
  const count = (y: number, m: number): number => y * 12 + m;
  const from = count(year(world.date), month(world.date)) - data.balance.accounts.check.months;
  const out = { noReceipt: 0, spent: 0 };
  for (const { month: id, lines } of group.ledger) {
    if (count(Number(id.slice(0, 4)), Number(id.slice(5))) <= from) continue;
    out.noReceipt += Math.max(0, -(lines.noReceipt ?? 0));
    out.spent += -sumOf(Object.fromEntries(Object.entries(lines).filter(([, euro]) => (euro ?? 0) < 0)));
  }
  return { noReceipt: Math.round(out.noReceipt), spent: Math.round(out.spent) };
}

/* --------------------------------------------------------------- the theft */

/** Euro a treasurer can take without the rent or the bills giving him away. */
export function withinReach(data: GameData, group: Group): number {
  const { floor, rentMonths } = data.balance.accounts.theft;
  if (group.hq && group.hq.owed > 0) return 0;
  const rent = group.hq ? rentOf(data, group.hq.level) : 0;
  return Math.max(0, group.treasury - floor - rentMonths * rent);
}

const isScared = (world: World, group: Group, memberId: string): boolean => {
  const { scared } = group.accounts;
  return scared?.memberId === memberId && scared.until > world.date;
};

/** What the treasurer takes today, 0 = nothing. The protagonist decides for himself. */
export function theftToday(world: World, data: GameData, group: Group): number {
  const cfg = data.balance.accounts.theft;
  const thief = treasurerOf(world, group);
  if (!thief || thief.id === world.protagonistId || dayOfMonth(world.date) !== cfg.day) return 0;
  const missing = cfg.honestFrom - thief.hidden.honesty;
  if (missing <= 0 || group.accounts.caught || group.accounts.check || isScared(world, group, thief.id)) return 0;
  const draw = (what: 'theft' | 'amount'): number => lot(world.seed, world.date, lotKey('accounts', what), group.id, thief.id);
  if (draw('theft') >= Math.min(cfg.maxChance, cfg.perPoint * missing)) return 0;
  const { min, max } = cfg.share;
  const amount = Math.round((withinReach(data, group) * (min + (max - min) * draw('amount'))) / cfg.round) * cfg.round;
  return amount < cfg.least ? 0 : Math.min(cfg.most, amount);
}

export function voiceLevel(data: GameData, group: Group): VoiceLevel {
  const { some, many } = data.balance.accounts.voices.levels;
  const { voices } = group.accounts;
  return voices >= many ? 'many' : voices >= some ? 'some' : 'none';
}

/* --------------------------------------------------------------- the check */

/** The group whose accounts the protagonist can have checked; else why he cannot. */
export function checkRunner(world: World, data: GameData): Group | AccountsError {
  const group = groupRunBy(world, data, [ROLE.viceLeader]);
  if (typeof group === 'string') return group;
  return treasurerOf(world, group)?.id === world.protagonistId ? 'own' : group;
}

export function checkBlock(world: World, data: GameData, group: Group): AccountsError | null {
  const { check, caught, lastCheck } = group.accounts;
  if (check) return 'checkOpen';
  if (caught) return 'waiting';
  // It depends on what anybody can read in the books, never on what somebody has taken.
  if (!treasurerOf(world, group) && spentLately(world, data, group).noReceipt === 0) return 'noTreasurer';
  return lastCheck && diffDays(lastCheck.on, world.date) < data.balance.accounts.check.pauseDays ? 'tooSoon' : null;
}

/** Is it up to the protagonist to have them checked? */
export function protagonistChecks(world: World, data: GameData, group: Group): boolean {
  const runner = checkRunner(world, data);
  return typeof runner !== 'string' && runner.id === group.id;
}

/** Who checks when it is not up to the protagonist: never him, never the treasurer. */
export function npcChecker(world: World, data: GameData, group: Group): string | null {
  const out = [world.protagonistId, treasurerOf(world, group)?.id ?? ''];
  return findRoleHolder(group, [ROLE.viceLeader, ROLE.groupLeader], out) ?? boardMemberIds(world, data, group).find((id) => !out.includes(id)) ?? null;
}

/** Who took the most and is still there, as long as he is not the one checking. */
export const biggest = (group: Group, byId: string): Shortfall | null =>
  group.accounts.taken.filter((s) => s.memberId !== byId).reduce<Shortfall | null>((best, s) => (best && best.amount >= s.amount ? best : s), null);

export function foundChance(world: World, data: GameData, group: Group, byId: string): number {
  const cfg = data.balance.accounts.check;
  const by = world.members[byId];
  if (!by || !biggest(group, byId)) return 0;
  const { organization, moneyManagement } = by.attributes;
  return clamp(
    cfg.base + (cfg.perVoice * group.accounts.voices) / 100 + (cfg.skill * (organization + moneyManagement - AVERAGE_PAIR)) / AVERAGE_PAIR,
    cfg.min,
    cfg.max,
  );
}

/* --------------------------------------------- the protagonist as treasurer */

/** The group whose cash box is in the protagonist's hands. */
export function ownCashBox(world: World): Group | null {
  const p = getProtagonist(world);
  const group = activeGroup(world, p.groupId);
  return group && treasurerOf(world, group)?.id === p.id ? group : null;
}

export const ownShortfall = (world: World, group: Group): Shortfall | undefined =>
  group.accounts.taken.find((s) => s.memberId === world.protagonistId);

/** First day he can take something again, null = now. */
export function ownRestsUntil(world: World, data: GameData, group: Group): GameDate | null {
  const last = ownShortfall(world, group)?.lastOn;
  const { restDays } = data.balance.accounts.own;
  return last && diffDays(last, world.date) < restDays ? addDays(last, restDays) : null;
}

export function takeBlock(world: World, data: GameData, group: Group, amount: number): AccountsError | null {
  const { check, caught } = group.accounts;
  if (check || caught) return 'checkOpen';
  if (withinReach(data, group) < amount) return 'outOfReach';
  return ownRestsUntil(world, data, group) ? 'takenLately' : null;
}

export function returnBlock(world: World, group: Group): AccountsError | null {
  const own = ownShortfall(world, group);
  if (!own) return 'nothingTaken';
  if (group.accounts.check || group.accounts.caught) return 'checkOpen';
  return getProtagonist(world).personalMoney < own.amount ? 'noMoney' : null;
}
