/**
 * How the trials go. Rules: TRIALS in the header of src/data/schemas/justiceBalance.ts.
 *   settleTrials(ctx)   day start: investigations that end, hearings held today
 */
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { TextParams } from '@/core/world';
import type { TrialOutcome } from '@/data/schemas/justiceBalance';
import { clamp, lot, round1 } from '@/sim/football/math';
import { activeGroup } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { nudge } from '@/sim/media/state';
import { getProtagonist, isProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { addGroupHeat, addMemberHeat } from './heat';
import { extendDaspo, payLegalCost } from './justice';
import { lawyerBill } from './lawyers';
import { lawNews, tellGroup, tellOwn } from './messages';
import { convictionChance, dismissalChance, gravityOf, guiltyChance } from './odds';
import { courtDay, dropStrays, openTrials } from './trials';
import type { Trial } from './types';
import { judgeOf } from './who';

const shifted = (value: number, delta: number): number => round1(clamp(value + delta, 0, 100));

/** own<Name> to the protagonist, member<Name> to the members of the group of the accused. */
function announce(ctx: SimContext, m: Member, group: Group | null, name: string, params: TextParams): void {
  if (isProtagonist(ctx.world, m.id)) tellOwn(ctx, `own${name}`, params);
  else if (group) tellGroup(ctx, group, `member${name}`, { member: m, params });
}

const MESSAGE: Record<TrialOutcome, string> = {
  dismissed: 'Dismissed',
  acquitted: 'Acquitted',
  fined: 'Fined',
  convicted: 'Convicted',
};

function closeRecord(ctx: SimContext, trial: Trial): void {
  const { world } = ctx;
  const { legalRecord } = getProtagonist(world);
  const record = legalRecord.find((c) => c.id === trial.recordId);
  if (record) {
    record.status = 'closed';
    record.outcome = trial.outcome as TrialOutcome;
    if (trial.fine > 0) record.fine = trial.fine;
    if (trial.months > 0) Object.assign(record, { months: trial.months, reporting: true });
  }
  // Charges that came while it was open were judged with it.
  const waiting = new Set(openTrials(world).map((t) => t.recordId));
  for (const c of legalRecord)
    if (c.status === 'open' && c.kind !== 'daspo' && !waiting.has(c.id)) c.status = 'closed';
}

function close(ctx: SimContext, trial: Trial, m: Member, outcome: TrialOutcome): void {
  const { world, data } = ctx;
  const cfg = data.balance.justice.trials;
  const gravity = gravityOf(data, trial.charge);
  const group = activeGroup(world, m.groupId);
  const params: TextParams = {};
  trial.stage = 'closed';
  trial.nextOn = world.date;
  trial.outcome = outcome;
  if (outcome === 'fined') {
    trial.fine = Math.round(cfg.fine.min + (cfg.fine.max - cfg.fine.min) * gravity);
    payLegalCost(world, data, m, trial.fine);
    params.fine = trial.fine;
  }
  if (outcome === 'convicted') {
    const { min, max } = cfg.convictionDaspo;
    trial.months = Math.round(min + (max - min) * gravity);
    Object.assign(params, { months: trial.months, date: extendDaspo(ctx, m, trial.months) });
  }

  const fx = cfg.effects[outcome];
  addMemberHeat(m, fx.heat);
  m.status.morale = shifted(m.status.morale, fx.morale);
  m.status.respect = shifted(m.status.respect, fx.respect);
  if (group) {
    addGroupHeat(group, fx.groupHeat);
    nudge(group, { cohesion: fx.cohesion });
  }
  if (isProtagonist(world, m.id)) {
    const p = getProtagonist(world);
    p.job.standing = shifted(p.job.standing, fx.job);
    p.personalLife.familyPressure = shifted(p.personalLife.familyPressure, fx.family);
    closeRecord(ctx, trial);
  }
  ctx.bus.emit('law:verdict', { memberId: m.id, outcome, charge: trial.charge });
  announce(ctx, m, group, MESSAGE[outcome], params);
  if (group) lawNews(ctx, group, outcome === 'dismissed' || outcome === 'acquitted' ? 'cleared' : 'sentence');

  const closed = world.law.trials.filter((t) => t.stage === 'closed');
  const old = new Set(closed.slice(0, Math.max(0, closed.length - cfg.kept)));
  if (old.size > 0) world.law.trials = world.law.trials.filter((t) => !old.has(t));
}

/** Left with the appointed lawyer although the group could pay a better one. */
function noteNeglect(ctx: SimContext, trial: Trial, m: Member): void {
  const { world, data } = ctx;
  const group = activeGroup(world, m.groupId);
  if (!group || isProtagonist(world, m.id) || trial.lawyer !== 'appointed') return;
  if (!lawyerBill(world, data, trial, 'trusted').enough) return;
  const { relation, cohesion, attachment } = data.balance.justice.lawyers.care.neglected;
  trial.neglected = true;
  const judge = judgeOf(world, data, group);
  if (judge) changeRelation(world, judge, m.id, relation);
  nudge(group, { cohesion });
  m.status.attachment = shifted(m.status.attachment, attachment);
}

export function settleTrials(ctx: SimContext): void {
  const { world, data } = ctx;
  dropStrays(world);
  for (const trial of openTrials(world)) {
    const m = world.members[trial.memberId];
    if (!m || trial.nextOn > world.date) continue;
    const happens = (key: 'dismissal' | 'guilt' | 'conviction', chance: number): boolean =>
      lot(world.seed, trial.id, lotKey('law', key)) < chance;
    if (trial.stage === 'investigation') {
      if (happens('dismissal', dismissalChance(world, data, trial))) {
        close(ctx, trial, m, 'dismissed');
        continue;
      }
      trial.stage = 'hearing';
      trial.nextOn = courtDay(world, trial.id, 'hearing', data.balance.justice.trials.hearingDays);
      announce(ctx, m, activeGroup(world, m.groupId), 'Hearing', { date: trial.nextOn });
      continue;
    }
    noteNeglect(ctx, trial, m);
    if (!happens('guilt', guiltyChance(world, data, trial))) close(ctx, trial, m, 'acquitted');
    else close(ctx, trial, m, happens('conviction', convictionChance(data, trial)) ? 'convicted' : 'fined');
  }
}
