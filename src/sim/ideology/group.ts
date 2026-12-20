/**
 * Group ideology (sez. 14.1): derived from the most influential members and from
 * the group's history; the leader can push it.
 *
 * deriveGroupIdeology (monthly, no RNG):
 *   w_m = memberInfluence(m)                     (sim/group/queries.ts)
 *   targetPosition  = sum(w * Im * pos) / sum(w * Im)        (0 if nobody cares)
 *   targetIntensity = sum(w * Im) / sum(w)
 *   target += ideologyPush (position, intensity)
 *   position = old * historyWeight + target * (1 - historyWeight)   (resetHistory: = target)
 *   axis = positionAxis(position) (symmetric rounding)
 *
 * pushGroupIdeology: the leader moves the line (Sonnet wires the leader command
 * and its checks of who may push). Members moved further away lose attachment and
 * morale at once; departures follow from attachment (sim/members/life.ts).
 */
import type { CommandResult } from '@/core/commands';
import { diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, round1 } from '@/sim/football/math';
import { groupMembers, memberInfluence } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { axisPosition, friction, POSITION_MAX, POSITION_MIN, positionAxis, symmetricRound } from './math';

const round3 = (x: number): number => symmetricRound(x * 1000) / 1000 || 0;

export function deriveGroupIdeology(
  world: World,
  data: GameData,
  group: Group,
  opts: { resetHistory?: boolean } = {},
): void {
  let wSum = 0;
  let wiSum = 0;
  let posSum = 0;
  for (const m of groupMembers(world, group)) {
    const w = memberInfluence(data, m);
    wSum += w;
    wiSum += w * m.ideology.intensity;
    posSum += w * m.ideology.intensity * axisPosition(m.ideology.axis);
  }
  if (wSum <= 0) return;
  const push = group.ideologyPush;
  const targetPos = (wiSum > 0 ? posSum / wiSum : 0) + push.position;
  const targetInt = wiSum / wSum + push.intensity;
  const h = opts.resetHistory ? 0 : data.balance.ideology.derivation.historyWeight;
  const position = clamp(group.ideologyPosition * h + targetPos * (1 - h), POSITION_MIN, POSITION_MAX);
  const intensity = clamp(group.ideology.intensity * h + targetInt * (1 - h), 0, 100);
  group.ideologyPosition = round3(position);
  group.ideology = { axis: positionAxis(position), intensity: Math.round(intensity) };
}

/** Monthly decay of the leader's push bias. */
export function decayIdeologyPush(data: GameData, group: Group): void {
  const k = 1 - data.balance.ideology.push.decayPerMonth;
  group.ideologyPush.position = round3(group.ideologyPush.position * k);
  group.ideologyPush.intensity = round3(group.ideologyPush.intensity * k);
}

/**
 * Pushes the group line by `position` axis steps (signed, |x| <= push.maxStep) and
 * `intensity` points (|x| <= push.maxIntensityStep). `byId` (the leader) is not hit.
 * Errors: error.group.pushCooldown, error.group.unknown.
 */
export function pushGroupIdeology(
  ctx: SimContext,
  groupId: string,
  shift: { position: number; intensity: number },
  byId: string | null = null,
): CommandResult {
  const { world, data } = ctx;
  const cfg = data.balance.ideology.push;
  const group = world.groups[groupId];
  if (!group || group.dissolvedOn) return { ok: false, errorKey: 'error.group.unknown' };
  if (group.ideologyPush.lastOn && diffDays(group.ideologyPush.lastOn, world.date) < cfg.cooldownDays)
    return { ok: false, errorKey: 'error.group.pushCooldown' };
  const dPos = clamp(shift.position, -cfg.maxStep, cfg.maxStep);
  const dInt = clamp(shift.intensity, -cfg.maxIntensityStep, cfg.maxIntensityStep);
  const before = { ideologyPosition: group.ideologyPosition, ideology: group.ideology };
  const afterPos = clamp(group.ideologyPosition + dPos, POSITION_MIN, POSITION_MAX);
  const afterInt = clamp(group.ideology.intensity + dInt, 0, 100);
  const after = {
    ideologyPosition: afterPos,
    ideology: { axis: positionAxis(afterPos), intensity: afterInt },
  };
  for (const m of groupMembers(world, group)) {
    if (m.id === byId) continue;
    const worse = friction(data, m.ideology, after) - friction(data, m.ideology, before);
    if (worse <= 0) continue;
    m.status.attachment = round1(clamp(m.status.attachment - cfg.attachmentHit * worse, 0, 100));
    m.status.morale = round1(clamp(m.status.morale - cfg.moraleHit * worse, 0, 100));
  }
  group.ideologyPush = {
    position: round3(group.ideologyPush.position + dPos),
    intensity: round3(group.ideologyPush.intensity + dInt),
    lastOn: world.date,
  };
  return { ok: true };
}
