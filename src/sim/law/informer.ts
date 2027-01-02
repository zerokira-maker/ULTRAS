/**
 * Who talks to the questura from inside our group. Rules: INFORMER in the header of
 * src/data/schemas/justiceBalance.ts. The player only ever sees the suspicion.
 *
 *   leakOf(world, group)            1 he talks, -1 he tells what we want, 0 nobody talks
 *   policeTip(...)                  what it is worth to the police in a fight (never in the hints of the UI)
 *   noteLeak(ctx, group, sign)      a search with finds, police in a fight: suspicion
 *   informerWeek / informerMonth    heat and suspicion of the week; decay, a new informer
 */
import { diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubGroup } from '@/sim/club/who';
import { clamp, lot } from '@/sim/football/math';
import { groupLeaderId, groupMembers } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { hasActiveDaspo } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';
import { isForgotten } from './banned';
import { pickWeighted } from './chance';
import { addGroupHeat, severityFactor } from './heat';
import { tellGroup } from './messages';
import { openTrialOf } from './trials';
import { protagonistJudges } from './who';

export type Leak = -1 | 0 | 1;

export function leakOf(world: World, group: Pick<Group, 'id'> | null | undefined): Leak {
  const { groupId, informer, fed } = world.law.security;
  if (!informer || !group || group.id !== groupId) return 0;
  return fed?.memberId === informer.memberId ? -1 : 1;
}

/** A factor as it works today: not at all, as it is, or the other way round. */
export const leakFactor = (factor: number, leak: Leak): number => factor ** leak;

export function policeTip(world: World, data: GameData, group: Group | undefined, ambush: boolean): number {
  const cfg = data.balance.justice.informer;
  const leak = leakOf(world, group);
  return leak === 0 ? 0 : leak * (cfg.police + (ambush ? cfg.ambush : 0));
}

export function stopInformer(world: World): void {
  const { security } = world.law;
  if (!security.informer) return;
  security.informer = null;
  security.lastInformerEnd = world.date;
}

function raiseSuspicion(ctx: SimContext, group: Group, points: number): void {
  const { world, data } = ctx;
  const { security } = world.law;
  const { some } = data.balance.justice.informer.suspicion.levels;
  const before = security.suspicion;
  security.suspicion = clamp(before + points, 0, 100);
  if (before < some && security.suspicion >= some && protagonistJudges(world, data, group))
    tellGroup(ctx, group, 'hint', { important: true });
}

export function noteLeak(ctx: SimContext, group: Group, sign: 'bySearch' | 'byPolice'): void {
  const cfg = ctx.data.balance.justice.informer.suspicion;
  if (ctx.world.law.security.groupId !== group.id) return;
  raiseSuspicion(ctx, group, cfg[sign] * (leakOf(ctx.world, group) === 1 ? 1 : cfg.coincidence));
}

/** Week end. */
export function informerWeek(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.justice.informer;
  const group = clubGroup(world);
  const leak = leakOf(world, group);
  if (!group || leak === 0) return;
  addGroupHeat(group, cfg.weeklyHeat * leak);
  if (leak === 1) raiseSuspicion(ctx, group, cfg.suspicion.weekly);
}

/** 0: he would never talk. */
export function informerWeight(world: World, data: GameData, m: Member): number {
  const { minRisk, lowMorale, pressure } = data.balance.justice.informer;
  if (m.hidden.informantRisk < minRisk) return 0;
  const neglected = world.law.trials.some((t) => t.memberId === m.id && t.neglected);
  return (
    (m.hidden.informantRisk - minRisk + 1) *
    (openTrialOf(world, m.id) ? pressure.trial : 1) *
    (hasActiveDaspo(m, world.date) ? pressure.daspo : 1) *
    (m.status.morale < lowMorale ? pressure.lowMorale : 1) *
    (neglected ? pressure.neglected : 1) *
    (isForgotten(world, data, m) ? data.balance.banned.forgotten.informer : 1)
  );
}

/** Month end. */
export function informerMonth(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.justice.informer;
  const { security } = world.law;
  security.suspicion = Math.max(0, security.suspicion - cfg.suspicion.decay);
  const group = clubGroup(world);
  const { informer, lastInformerEnd } = security;
  if (!group || group.id !== security.groupId || informer) return;
  if (lastInformerEnd && diffDays(lastInformerEnd, world.date) < cfg.restDays) return;
  const chance = cfg.monthlyChance * (group.stats.heat / 100) * severityFactor(world, data, group);
  if (lot(world.seed, world.date, lotKey('law', 'informer')) >= chance) return;
  const weights = new Map<string, number>();
  for (const m of groupMembers(world, group)) {
    if (m.id === world.protagonistId || m.id === groupLeaderId(group)) continue;
    const weight = informerWeight(world, data, m);
    if (weight > 0) weights.set(m.id, weight);
  }
  const u = lot(world.seed, world.date, lotKey('law', 'informerWho'));
  const memberId = pickWeighted([...weights.keys()], (id) => weights.get(id) ?? 0, u);
  if (!memberId) return;
  security.informer = { memberId, since: world.date };
  ctx.bus.emit('law:informerStart', { memberId });
}
