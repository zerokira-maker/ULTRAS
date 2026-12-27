/**
 * Stops (fermi), arrests and DASPO (sez. 19). Balance: law.json stop / arrest / daspo.
 *
 *   stopMember(ctx, memberId, roll)    identification + heat + legal cost + DASPO chance
 *   arrestMember(ctx, memberId, roll)  heavier version of the same
 *   assignDaspo(ctx, memberId, { gravity, months?, reporting? }, roll)
 *   expireDaspos(ctx)                  daily (law system)
 *   extendDaspo(ctx, m, months)        DASPO of a sentence, after the one he has
 *   daspoMonths(world, data, gravity, repeat)
 * An arrest, and some stops, open a trial (trials.ts).
 * `roll` returns floats in [0, 1): pass `() => ctx.rng.float()` from commands and clash
 * resolution, or a lot-based roller from pure flows. Every draw goes through it.
 *
 * Legal costs: the member's group legal fund pays first (cassa legale, sez. 21); the rest
 * comes from the protagonist's money (protagonist) or the group treasury (NPC), never
 * below zero. Protagonist cases go to his legalRecord and to the inbox.
 * Text keys (content agent): inbox.law.{stop|arrest|daspo|daspoExpired}.{title|body}
 *   params: {months} {until} {reporting} (0/1) {cost}.
 */
import { moveCash, moveLegalFund } from '@/sim/economy/ledger';
import { movePurse } from '@/sim/economy/purse';
import { addDays, daysInMonth, parseDate, formatDate, type GameDate } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, lot, round1 } from '@/sim/football/math';
import { isProtagonist } from '@/sim/members/people';
import type { Daspo, LegalCase, Member, Protagonist } from '@/sim/members/types';
import { daspoFactor } from '@/sim/politics/measures';
import { addMemberHeat, severityFactor } from './heat';
import { openTrial } from './trials';

export type Roll = () => number;

const NS = ['inbox', 'law'].join('.');

export function addMonths(date: GameDate, months: number): GameDate {
  const { year, month, day } = parseDate(date);
  const total = year * 12 + (month - 1) + months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return formatDate({ year: y, month: m, day: Math.min(day, daysInMonth(y, m)) });
}

function protagonistOf(world: World, m: Member): Protagonist | null {
  return isProtagonist(world, m.id) ? (m as Protagonist) : null;
}

/** DASPO length in months for an incident of `gravity` 0-1, under the measures of today (sim/politics). */
export function daspoMonths(world: World, data: GameData, gravity: number, repeat: boolean): number {
  const cfg = data.balance.law.daspo;
  const s = (world.law?.questore.severity ?? data.balance.law.questore.initial) / 100;
  const mix = cfg.severityShare * s + (1 - cfg.severityShare) * clamp(gravity, 0, 1);
  let months = cfg.minMonths + (cfg.maxMonths - cfg.minMonths) * mix;
  if (repeat) months *= cfg.repeatFactor;
  months *= daspoFactor(world, data);
  return Math.round(clamp(months, cfg.minMonths, cfg.capMonths));
}

function hadDaspo(world: World, m: Member): boolean {
  if (m.status.daspo) return true;
  const p = protagonistOf(world, m);
  return p !== null && p.legalRecord.some((c) => c.kind === 'daspo' || c.outcome === 'convicted');
}

export interface DaspoInput {
  gravity: number;
  /** Override the computed length. */
  months?: number;
  /** Override the obbligo di firma draw. */
  reporting?: boolean;
}

export interface AssignedDaspo {
  daspo: Daspo;
  /** Length of this decision (the stored DASPO may run longer if one was already active). */
  months: number;
}

/** Assigns (or extends) a DASPO. */
export function assignDaspo(ctx: SimContext, memberId: string, input: DaspoInput, roll: Roll): AssignedDaspo | null {
  const { world, data } = ctx;
  const m = world.members[memberId];
  if (!m) return null;
  const cfg = data.balance.law.daspo;
  const months = input.months ?? daspoMonths(world, data, input.gravity, hadDaspo(world, m));
  const reporting = input.reporting ?? roll() < cfg.reportingBase + cfg.reportingPerGravity * clamp(input.gravity, 0, 1);
  const until = addDays(addMonths(world.date, months), -1);
  const prev = m.status.daspo;
  const daspo: Daspo = {
    from: prev && prev.until >= world.date ? prev.from : world.date,
    until: prev && prev.until > until ? prev.until : until,
    reporting: reporting || (prev?.reporting ?? false),
  };
  m.status.daspo = daspo;
  const p = protagonistOf(world, m);
  if (p) {
    p.legalRecord.push({ id: newId(world, 'case'), kind: 'daspo', openedOn: world.date, status: 'open', months, reporting });
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${NS}.daspo.title`,
      bodyKey: `${NS}.daspo.body`,
      params: { months, until: daspo.until, reporting: reporting ? 1 : 0 },
      important: true,
    });
  }
  ctx.bus.emit('law:daspo', { memberId, months, reporting });
  return { daspo, months };
}

/**
 * DASPO with obbligo di firma decided by a sentence: it starts when the one he has ends and never goes
 * beyond the cap from today. Returns its last day. The caller tells it and keeps it in the record.
 */
export function extendDaspo(ctx: SimContext, m: Member, months: number): GameDate {
  const { world, data } = ctx;
  const prev = m.status.daspo && m.status.daspo.until >= world.date ? m.status.daspo : null;
  const last = (from: GameDate, n: number): GameDate => addDays(addMonths(from, n), -1);
  const cap = last(world.date, data.balance.law.daspo.capMonths);
  let until = last(prev ? addDays(prev.until, 1) : world.date, months);
  if (until > cap) until = prev && prev.until > cap ? prev.until : cap;
  m.status.daspo = { from: prev?.from ?? world.date, until, reporting: true };
  ctx.bus.emit('law:daspo', { memberId: m.id, months, reporting: true });
  return until;
}

/** Daily: DASPO past their end are lifted. */
export function expireDaspos(ctx: SimContext): void {
  const { world } = ctx;
  for (const m of Object.values(world.members)) {
    if (!m.status.daspo || m.status.daspo.until >= world.date) continue;
    m.status.daspo = null;
    const p = protagonistOf(world, m);
    if (!p) continue;
    for (const c of p.legalRecord) if (c.kind === 'daspo' && c.status === 'open') c.status = 'closed';
    pushMessage(ctx, { kind: 'info', titleKey: `${NS}.daspoExpired.title`, bodyKey: `${NS}.daspoExpired.body`, params: {} });
  }
}

/**
 * Pays a legal cost: group legal fund, then the protagonist's money or, for the others,
 * the group treasury up to law.maxTreasuryShare (never below 0; the rest goes unpaid).
 */
export function payLegalCost(world: World, data: GameData, m: Member, cost: number): number {
  if (cost <= 0) return 0;
  let left = cost;
  const g = m.groupId ? world.groups[m.groupId] : undefined;
  if (g) {
    left += moveLegalFund(world, data, g, 'costs', -left);
  }
  if (left > 0 && isProtagonist(world, m.id)) {
    left += movePurse(world, data, 'legal', -left);
  } else if (left > 0 && g) {
    const cap = Math.max(0, g.treasury) * data.balance.law.maxTreasuryShare;
    left += moveCash(world, data, g, 'legal', -Math.min(cap, left));
  }
  return round1(cost - left);
}

export interface JusticeResult {
  daspo: AssignedDaspo | null;
  cost: number;
}

function process(ctx: SimContext, kind: 'stop' | 'arrest', memberId: string, roll: Roll): JusticeResult {
  const { world, data } = ctx;
  const m = world.members[memberId];
  if (!m) return { daspo: null, cost: 0 };
  const cfg = data.balance.law[kind];
  addMemberHeat(m, cfg.heat);
  const cost = payLegalCost(world, data, m, cfg.legalCost);
  const p = protagonistOf(world, m);
  const record: LegalCase | undefined = p ? { id: newId(world, 'case'), kind, openedOn: world.date, status: 'closed' } : undefined;
  if (p && record) {
    p.legalRecord.push(record);
    pushMessage(ctx, { kind: 'info', titleKey: `${NS}.${kind}.title`, bodyKey: `${NS}.${kind}.body`, params: { cost }, important: true });
  }
  ctx.bus.emit('law:case', { memberId, kind });
  const daspo =
    roll() < clamp(cfg.daspoChance * severityFactor(world, data, world.groups[m.groupId ?? '']), 0, 1)
      ? assignDaspo(ctx, memberId, { gravity: cfg.gravity }, roll)
      : null;
  const { chargedStop } = data.balance.justice.trials;
  if (kind === 'arrest' || lot(world.seed, world.date, lotKey('law', 'charged'), memberId) < chargedStop)
    openTrial(ctx, memberId, kind, record);
  return { daspo, cost };
}

export function stopMember(ctx: SimContext, memberId: string, roll: Roll): JusticeResult {
  return process(ctx, 'stop', memberId, roll);
}

export function arrestMember(ctx: SimContext, memberId: string, roll: Roll): JusticeResult {
  return process(ctx, 'arrest', memberId, roll);
}
