/**
 * Heat (attenzione delle forze dell'ordine, sez. 19) and the questore (balance law.json).
 *
 *   addMemberHeat(m, delta) / addGroupHeat(g, delta)   clamped 0-100, one decimal
 *   decayHeat(world, data)                              weekly decay (law system), never below 0:
 *                                                       member -= weeklyDecayMember (points)
 *                                                       group  -= max(min, heat * rate)
 *   strictChecks(data, group)                           stricter stadium checks (gate factors)
 *   severityFactor(world, data, group?)                 1 + (s - 50)/50 * effect (police, DASPO), x the
 *                                                       public image of the group whose business it is
 *   noteIncident(world, data, gravity)                  a serious incident hardens the questore
 *   driftQuestore(world, data)                          monthly, pure lot (no RNG stream)
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { lotKey } from '@/core/lots';
import { clamp, lot, round1 } from '@/sim/football/math';
import type { Group } from '@/sim/group/types';
import type { Member } from '@/sim/members/types';

export function addMemberHeat(m: Pick<Member, 'status'>, delta: number): void {
  m.status.heat = round1(clamp(m.status.heat + delta, 0, 100));
}

export function addGroupHeat(g: Pick<Group, 'stats'>, delta: number): void {
  g.stats.heat = round1(clamp(g.stats.heat + delta, 0, 100));
}

export function decayHeat(world: World, data: GameData): void {
  const cfg = data.balance.law.heat;
  for (const m of Object.values(world.members)) if (m.status.heat > 0) addMemberHeat(m, -cfg.weeklyDecayMember);
  const { rate, min } = cfg.weeklyDecayGroup;
  for (const g of Object.values(world.groups))
    if (g.stats.heat > 0) addGroupHeat(g, -Math.max(min, g.stats.heat * rate));
}

export function strictChecks(data: GameData, group: Pick<Group, 'stats'> | null): boolean {
  return group !== null && group.stats.heat >= data.balance.law.thresholds.strictChecks;
}

export function severityFactor(world: World, data: GameData, group?: Pick<Group, 'stats'> | null): number {
  const { questore, image } = data.balance.law;
  const s = world.law?.questore.severity ?? questore.initial;
  const disliked = group ? (data.balance.media.neutralImage - group.stats.publicImage) / 50 : 0;
  return (1 + ((s - 50) / 50) * questore.effect) * (1 + disliked * image.effect);
}

export function noteIncident(world: World, data: GameData, gravity: number): void {
  const cfg = data.balance.law.questore;
  const q = world.law.questore;
  q.severity = round1(clamp(q.severity + cfg.perIncident * clamp(gravity, 0, 1), cfg.min, cfg.max));
}

export function driftQuestore(world: World, data: GameData): void {
  const cfg = data.balance.law.questore;
  const q = world.law.questore;
  const u = lot(world.seed, world.date, lotKey('law', 'questore'));
  const next = q.severity + (cfg.mean - q.severity) * cfg.reversion + cfg.noise * (2 * u - 1);
  q.severity = round1(clamp(next, cfg.min, cfg.max));
}
