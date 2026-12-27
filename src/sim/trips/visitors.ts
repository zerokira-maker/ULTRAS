/**
 * The visitors at home (P5): on some match days the group learns where the travelling fanbase
 * will pass and may ambush them. Only the decision is modelled (sez. 3).
 *
 * Chance by rivalry type (balance clashes.homeAmbush); the meeting is at the station (when the
 * day starts) or at the outflow (after the match). The escort follows the questura's rule for
 * trips (sim/trips/prescriptions.ts). Pure lots keyed by (seed, match): no RNG stream.
 */
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { plansToAttend } from '@/sim/career/attendance';
import { openClash, protagonistCanBeThere } from '@/sim/clashes/open';
import { todaysMatch } from '@/sim/events/context';
import { lot } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { getProtagonist } from '@/sim/members/people';
import { guestsOut } from '@/sim/politics/measures';
import { getRivalry } from '@/sim/rivals/relations';
import { plannerGroup } from '@/sim/support/planBase';
import { prescriptionChance } from './prescriptions';

export function visitorsAmbush(ctx: SimContext, when: 'arrival' | 'outflow'): void {
  const { world, data } = ctx;
  const today = todaysMatch(world, data);
  const group = plannerGroup(world);
  if (!today || !today.home || !group) return;
  const match = findMatch(world, today.matchId)!.match;
  if (match.neutral || (when === 'outflow' && !today.played) || guestsOut(world, data, match)) return;
  const u = (what: string): number => lot(world.seed, today.matchId, lotKey('clashes', 'ambush'), what);
  const type = getRivalry(world, data, world.followedClubId, today.clubId).type;
  if (u('chance') >= data.balance.clashes.homeAmbush.chance[type]) return;
  const place = u('place') < 0.5 ? 'station' : 'outflow';
  if ((place === 'outflow') !== (when === 'outflow')) return;
  openClash(ctx, {
    place,
    ground: 'home',
    opponentClubId: today.clubId,
    groupId: group.id,
    matchId: today.matchId,
    escort: u('escort') < prescriptionChance(world, data, group, today.clubId, 'escort'),
    canAmbush: true,
    opportunity: true,
    pezzaPresent: false,
    protagonistPresent: plansToAttend(world, getProtagonist(world), match) && protagonistCanBeThere(ctx, place),
  });
}
