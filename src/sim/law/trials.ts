/**
 * Trials in world.law.trials (sez. 19): which ones are open, how they start. How they go: verdict.ts.
 *
 *   openTrials(world)                          still ours, soonest date first
 *   openTrial(ctx, memberId, charge, record?)  opens one, or makes the one he has heavier
 */
import { addDays, weekday, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { TrialCharge } from '@/data/schemas/justiceBalance';
import { clubGroup } from '@/sim/club/who';
import { lot } from '@/sim/football/math';
import { fullName, getProtagonist, isProtagonist } from '@/sim/members/people';
import type { LegalCase, Member } from '@/sim/members/types';
import { lawNews, tellGroup, tellOwn } from './messages';
import { gravityOf } from './odds';
import type { Trial } from './types';
import { protagonistJudges } from './who';

const SUNDAY = 0;
const SATURDAY = 6;

/** That day, or the Monday after when it falls on a weekend. */
export function workingDay(date: GameDate): GameDate {
  const day = weekday(date);
  return day === SATURDAY ? addDays(date, 2) : day === SUNDAY ? addDays(date, 1) : date;
}

export function courtDay(
  world: Pick<World, 'seed' | 'date'>,
  trialId: string,
  stage: 'investigation' | 'hearing',
  span: { min: number; max: number },
): GameDate {
  const u = lot(world.seed, trialId, lotKey('law', 'courtDay'), stage);
  return workingDay(addDays(world.date, span.min + Math.floor(u * (span.max - span.min + 1))));
}

/** Our business: the protagonist, or a member of our group. */
function isOurs(world: World, memberId: string): boolean {
  if (isProtagonist(world, memberId)) return true;
  const groupId = world.members[memberId]?.groupId;
  return !!groupId && groupId === clubGroup(world)?.id;
}

export function openTrials(world: World): Trial[] {
  return world.law.trials
    .filter((t) => t.stage !== 'closed' && isOurs(world, t.memberId))
    .sort((a, b) => (a.nextOn < b.nextOn ? -1 : a.nextOn > b.nextOn ? 1 : 0));
}

export const openTrialOf = (world: World, memberId: string): Trial | null =>
  openTrials(world).find((t) => t.memberId === memberId) ?? null;

/** Who left the group takes his open trial with him. */
export function dropStrays(world: World): void {
  world.law.trials = world.law.trials.filter((t) => t.stage === 'closed' || isOurs(world, t.memberId));
}

export function newTrial(
  world: World,
  data: GameData,
  m: Member,
  charge: TrialCharge,
  recordId: string | null,
): Trial {
  const id = newId(world, 'trial');
  return {
    id,
    memberId: m.id,
    name: fullName(m),
    charge,
    openedOn: world.date,
    stage: 'investigation',
    nextOn: courtDay(world, id, 'investigation', data.balance.justice.trials.investigationDays),
    lawyer: 'appointed',
    paid: 0,
    paidByFund: 0,
    odds: 0,
    outcome: null,
    fine: 0,
    months: 0,
    neglected: false,
    recordId,
  };
}

/** The protagonist's case stays open until the verdict. `record`: the one of the stop or arrest, if any. */
function ownRecord(world: World, charge: TrialCharge, record: LegalCase | undefined): string {
  const { legalRecord } = getProtagonist(world);
  if (!record) {
    record = { id: newId(world, 'case'), kind: charge, openedOn: world.date, status: 'open' };
    legalRecord.push(record);
  }
  record.status = 'open';
  return record.id;
}

export const chargeLabel = (charge: TrialCharge): string => `$t(lawMsg.charge.${charge})`;

export function openTrial(
  ctx: SimContext,
  memberId: string,
  charge: TrialCharge,
  record?: LegalCase,
): Trial | null {
  const { world, data } = ctx;
  const m = world.members[memberId];
  if (!m || !isOurs(world, memberId)) return null;
  const own = isProtagonist(world, memberId);
  const recordId = own ? ownRecord(world, charge, record) : null;
  const current = openTrialOf(world, memberId);
  if (current) {
    if (gravityOf(data, charge) > gravityOf(data, current.charge)) current.charge = charge;
    return null;
  }
  const trial = newTrial(world, data, m, charge, recordId);
  world.law.trials.push(trial);
  ctx.bus.emit('law:trialOpened', { trialId: trial.id, memberId, charge });

  const params = { charge: chargeLabel(charge), date: trial.nextOn };
  const group = clubGroup(world);
  if (own) tellOwn(ctx, 'ownOpened', params);
  else if (group && protagonistJudges(world, data, group))
    tellGroup(ctx, group, 'memberOpened', { member: m, params, important: true });
  if (group && m.groupId === group.id && charge === 'arrest') lawNews(ctx, group, 'investigation');
  return trial;
}
