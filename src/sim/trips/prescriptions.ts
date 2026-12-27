/**
 * Questura prescriptions for an away trip (sez. 17, 19): total ban, residents ban, escort,
 * mandatory route, fixed schedule. Pure lots keyed by (seed, match, kind): no RNG stream.
 * The measures of the government come with them (sim/politics/measures.ts): these are known in
 * advance and are the same for everybody.
 *   chance = clamp((base + perHostility * hostility + heatWeight * groupHeat/100) * severity, 0, max)
 * hostility comes from the rivalry type with the host fanbase (balance trips.prescriptions.hostility),
 * severity from the questore and the public image of the group (law.severityFactor). The questura decides decideDays before the
 * match; until then the view shows the provisional result (same lots: it only changes with heat,
 * rivalry and severity).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { lotKey } from '@/core/lots';
import { clamp, lot } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import type { Group } from '@/sim/group/types';
import { severityFactor } from '@/sim/law/heat';
import { rulesFor } from '@/sim/politics/measures';
import { getRivalry } from '@/sim/rivals/relations';
import type { TripPrescriptions } from './types';

export type PrescriptionKind = 'totalBan' | 'residentsBan' | 'escort' | 'mandatoryRoute' | 'schedule';

/** Hostility 0-1 of the host fanbase towards the followed one. */
export function hostilityOf(world: World, data: GameData, opponentId: string): number {
  const type = getRivalry(world, data, world.followedClubId, opponentId).type;
  return data.balance.trips.prescriptions.hostility[type];
}

export function prescriptionChance(
  world: World,
  data: GameData,
  group: Pick<Group, 'stats'> | null,
  opponentId: string,
  kind: PrescriptionKind,
): number {
  const rule = data.balance.trips.prescriptions[kind];
  const heat = (group?.stats.heat ?? 0) / 100;
  const p = (rule.base + rule.perHostility * hostilityOf(world, data, opponentId) + rule.heatWeight * heat) * severityFactor(world, data, group);
  return clamp(p, 0, rule.max);
}

export function computePrescriptions(
  world: World,
  data: GameData,
  group: Pick<Group, 'stats'> | null,
  matchId: string,
  opponentId: string,
  decided: boolean,
): TripPrescriptions {
  const draw = (kind: PrescriptionKind): boolean =>
    lot(world.seed, matchId, lotKey('trips', 'prescription'), kind) < prescriptionChance(world, data, group, opponentId, kind);
  const escort = draw('escort');
  const match = findMatch(world, matchId)?.match;
  const rules = match ? rulesFor(world, data, match) : null;
  const banned = draw('totalBan');
  return {
    banned: banned || !!rules?.ban,
    bannedBy: rules?.ban?.kind ?? (banned ? 'questura' : null),
    measures: rules ? (rules.ban ? [rules.ban] : rules.limits).map(({ kind, until }) => ({ kind, until })) : [],
    share: rules?.tripShare ?? 1,
    residentsBan: draw('residentsBan'),
    escort,
    // An escorted trip always follows a fixed route.
    mandatoryRoute: escort || draw('mandatoryRoute'),
    fixedSchedule: draw('schedule'),
    decided,
  };
}
