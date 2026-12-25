/**
 * The check inside the group: who talks to the questura? Rules: CHECK in the header of
 * src/data/schemas/justiceBalance.ts. What is done with the name it gives: suspect.ts.
 *
 *   checkBlock(world, data)       why a check cannot start today
 *   startCheck(ctx, group, byId)  command, NPC
 *   settleCheck(ctx, group)       day start: the answer
 *   npcCheck(ctx)                 week end: when it is not up to the protagonist
 */
import { addDays, diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubGroup } from '@/sim/club/who';
import { clamp, lot, round1 } from '@/sim/football/math';
import { groupLeaderId, groupMembers } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { nudge } from '@/sim/media/state';
import { getRelation, RELATION_MAX } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { pickWeighted } from './chance';
import { leakOf } from './informer';
import { tellGroup } from './messages';
import { giveName } from './suspect';
import { judgeOf, protagonistJudges, type LawError } from './who';

export function checkBlock(world: World, data: GameData): LawError | null {
  const { check, suspect, fed, lastCheckOn } = world.law.security;
  if (check) return 'checkOpen';
  if (suspect) return 'suspectOpen';
  if (fed) return 'feeding';
  if (lastCheckOn && diffDays(lastCheckOn, world.date) < data.balance.justice.check.pauseDays)
    return 'checkPause';
  return null;
}

/** Everybody in the group feels it. */
export function shakeGroup(
  world: World,
  group: Group,
  { cohesion, morale }: { cohesion: number; morale: number },
): void {
  nudge(group, { cohesion });
  for (const m of groupMembers(world, group))
    m.status.morale = round1(clamp(m.status.morale + morale, 0, 100));
}

export function startCheck(ctx: SimContext, group: Group, byId: string): void {
  const { world, data } = ctx;
  const cfg = data.balance.justice.check;
  const { security } = world.law;
  security.check = { byId, startedOn: world.date, dueOn: addDays(world.date, cfg.days) };
  security.lastCheckOn = world.date;
  shakeGroup(world, group, cfg);
  if (byId !== world.protagonistId) tellGroup(ctx, group, 'checkStarted', { member: world.members[byId] });
}

/** Chance of the right name for who runs the check. */
export function checkChance(world: World, data: GameData, group: Group, by: Member | undefined): number {
  const cfg = data.balance.justice.check;
  const { informer, suspicion } = world.law.security;
  if (leakOf(world, group) !== 1 || !by || informer?.memberId === by.id) return 0;
  const { leadership, composure } = by.attributes;
  return clamp(
    cfg.base + (cfg.perSuspicion * suspicion) / 100 + (cfg.skill * (leadership + composure - 20)) / 20,
    0,
    1,
  );
}

function innocent(ctx: SimContext, group: Group, byId: string): string | null {
  const { world } = ctx;
  const out = [byId, world.protagonistId, groupLeaderId(group), world.law.security.informer?.memberId];
  return pickWeighted(
    group.memberIds.filter((id) => !out.includes(id)),
    (id) => 1 + RELATION_MAX - getRelation(world, byId, id),
    lot(world.seed, world.date, lotKey('law', 'checkWho')),
  );
}

export function settleCheck(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.justice.check;
  const { security } = world.law;
  if (!security.check || security.check.dueOn > world.date) return;
  const { byId } = security.check;
  security.check = null;
  const by = group.memberIds.includes(byId) ? byId : judgeOf(world, data, group);
  const draw = (key: 'check' | 'checkWrong' | 'clues'): number =>
    lot(world.seed, world.date, lotKey('law', key));
  const right = draw('check') < checkChance(world, data, group, world.members[by ?? '']);
  let memberId: string | null = null;
  if (right) memberId = security.informer?.memberId ?? null;
  else if (by && draw('checkWrong') < cfg.wrong) memberId = innocent(ctx, group, by);
  if (!memberId) {
    tellGroup(ctx, group, 'checkNothing');
    return;
  }
  const strong = draw('clues') < (right ? cfg.strong.right : cfg.strong.wrong);
  giveName(ctx, group, memberId, strong ? 'strong' : 'weak');
}

export function npcCheck(ctx: SimContext): void {
  const { world, data } = ctx;
  const group = clubGroup(world);
  if (!group || world.law.security.suspicion < data.balance.justice.check.npcAt) return;
  if (protagonistJudges(world, data, group) || checkBlock(world, data)) return;
  const judge = judgeOf(world, data, group);
  if (judge) startCheck(ctx, group, judge);
}
