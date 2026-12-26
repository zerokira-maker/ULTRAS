/**
 * Day start of world.law.security: keeps it in step with the group it is about, then runs what is due.
 * Rules: INFORMER and CHECK in the header of src/data/schemas/justiceBalance.ts.
 */
import { diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import { clubGroup } from '@/sim/club/who';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { settleCheck } from './check';
import { stopInformer } from './informer';
import { tellGroup } from './messages';
import { clearSuspect, settleFed, settleTruth, suspectWaits } from './suspect';
import { emptySecurity } from './types';
import { protagonistJudges } from './who';

/** Everything starts again with another group: the trials of the old one are not our business either. */
function changeGroup(ctx: SimContext, group: Group | null): void {
  const { world } = ctx;
  clearSuspect(world);
  world.law.security = { ...emptySecurity(), groupId: group?.id ?? null };
  world.law.trials = world.law.trials.filter(
    (t) => t.memberId === world.protagonistId || group?.memberIds.includes(t.memberId),
  );
}

/** Who is gone, leads the group or is tired of it stops talking; a decision nobody can take is dropped. */
function syncPeople(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const { security } = world.law;
  const { informer, suspect } = security;
  const gone = (id: string): boolean => !group.memberIds.includes(id);
  const { fed } = security;
  if (fed && gone(fed.memberId)) {
    security.fed = null;
    // Whether he talked or not: the message gives nothing away.
    tellGroup(ctx, group, 'fedGone', { member: world.members[fed.memberId], params: { member: fed.name } });
  }
  if (informer) {
    const tired =
      security.fed?.memberId !== informer.memberId &&
      diffDays(informer.since, world.date) >= data.balance.justice.informer.lifeDays;
    if (tired || gone(informer.memberId) || groupLeaderId(group) === informer.memberId) stopInformer(world);
  }
  if (!suspect) return;
  const open = protagonistJudges(world, data, group) && suspectWaits(world, suspect);
  if (!open || gone(suspect.memberId)) clearSuspect(world);
}

export function settleSecurity(ctx: SimContext): void {
  const group = clubGroup(ctx.world);
  if ((group?.id ?? null) !== ctx.world.law.security.groupId) changeGroup(ctx, group);
  if (!group) return;
  syncPeople(ctx, group);
  settleFed(ctx, group);
  settleTruth(ctx, group);
  settleCheck(ctx, group);
}
