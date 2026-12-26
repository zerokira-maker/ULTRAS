/** What events and tasks read and change of justice (conditions and effects of schemas/events.ts). */
import { diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, Effect, TrialFilter } from '@/data/schemas/events';
import { moveLegalFund } from '@/sim/economy/ledger';
import { clamp } from '@/sim/football/math';
import { activeGroup, protagonistGroupId } from '@/sim/group/queries';
import { answerSuspect } from './suspect';
import { openTrialOf, openTrials } from './trials';
import type { Trial } from './types';
import { judgedGroup } from './who';

type LawCondition = Extract<Condition, { type: 'trial' | 'judges' }>;
type LawEffect = Extract<Effect, { type: 'trialOdds' | 'legalFund' | 'informer' }>;
type Actors = Record<string, string>;

const matches = (world: World, t: Trial, { stage, charges, maxDays }: TrialFilter): boolean =>
  (stage === undefined || t.stage === stage) &&
  (charges === undefined || charges.includes(t.charge)) &&
  (maxDays === undefined || diffDays(world.date, t.nextOn) <= maxDays);

/** Pick `accused`: the first of these members with such an open trial, soonest date first. */
export const accusedAmong = (world: World, ids: readonly string[], filter: TrialFilter = {}): string | null =>
  openTrials(world).find((t) => ids.includes(t.memberId) && matches(world, t, filter))?.memberId ?? null;

export function lawCondition(world: World, data: GameData, c: LawCondition, actors: Actors): boolean {
  if (c.type === 'judges') return (typeof judgedGroup(world, data) !== 'string') === c.value;
  const own = openTrials(world).filter((t) => t.memberId === world.protagonistId);
  if (c.who === 'own') return own.some((t) => matches(world, t, c));
  const group = activeGroup(world, protagonistGroupId(world));
  const members = openTrials(world).filter((t) => !own.includes(t) && group?.memberIds.includes(t.memberId));
  const named = members.filter((t) => Object.values(actors).includes(t.memberId));
  return (named.length > 0 ? named : members).some((t) => matches(world, t, c));
}

export function applyLawEffect(ctx: SimContext, e: LawEffect, actors: Actors): void {
  const { world, data } = ctx;
  const idOf = (name: string | undefined): string | undefined =>
    !name || name === 'protagonist' ? world.protagonistId : actors[name];
  switch (e.type) {
    case 'trialOdds': {
      // Nothing when it has closed in the meantime.
      const trial = openTrialOf(world, idOf(e.target) ?? '');
      const cap = data.balance.justice.trials.oddsCap;
      if (trial) trial.odds = Math.round(clamp(trial.odds + e.delta, -cap, cap) * 1000) / 1000;
      return;
    }
    case 'legalFund': {
      const group = activeGroup(world, protagonistGroupId(world));
      if (group) moveLegalFund(world, data, group, 'events', e.delta);
      return;
    }
    case 'informer':
      answerSuspect(ctx, e.op, idOf(e.target));
      return;
  }
}
