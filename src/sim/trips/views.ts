/**
 * View model of the trips screen (read-only, never draws RNG).
 *   getTripsView(world, data)   the next away fixtures with plan, options and prescriptions; history
 * Labels: trip.transport.<kind>, trip.status.<status>, rivalry.type.<type>, clash.resolution.<resolution>.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ClashResolution } from '@/data/schemas/clashesBalance';
import { clubDistanceKm, matchCost, plansToAttend } from '@/sim/career/attendance';
import { commitmentIn, matchSlot, type Commitment } from '@/sim/career/job';
import { clubDef } from '@/sim/football/defs';
import { groupSize } from '@/sim/clashes/power';
import { getProtagonist } from '@/sim/members/people';
import { getRivalry } from '@/sim/rivals/relations';
import type { RivalryType } from '@/sim/rivals/types';
import { daysBetween, plannerGroup } from '@/sim/support/planBase';
import { canEdit, partRight, type PartRight } from '@/sim/career/powers';
import { ownerView, type OwnerRef } from '@/sim/support/views';
import { travelMark, type Tiredness } from './character';
import { computePrescriptions } from './prescriptions';
import {
  crossesSea,
  defaultParticipants,
  guestSeats,
  maxParticipants,
  quote,
  ticketPrice,
  transportBlock,
  upcomingAway,
  type TransportBlock,
} from './plan';
import { matchWeatherView, type WeatherView } from '@/sim/weather/views';
import { TRANSPORTS, type Transport, type TripBan, type TripPrescriptions, type TripStatus } from './types';

export interface TripOptionView {
  transport: Transport;
  block: TransportBlock | null;
  capacity: number;
  /** Most people this transport can take now (guest sector, group, residents ban). */
  max: number;
  /** Quote for the headcount of the plan (or the default). */
  cost: number;
  groupPays: number;
  perHead: number;
  vehicles: number;
  /** How one gets there with it. */
  tiredness: Tiredness;
}

export interface TripMatchView {
  matchId: string;
  date: string;
  kickoff: string;
  opponentId: string;
  opponentName: string;
  km: number;
  /** Where the match is played. Null: too early for a forecast. */
  weather: WeatherView | null;
  rivalry: RivalryType;
  /** 'unplanned' = the group has not organised it yet (beyond the horizon). */
  status: TripStatus | 'unplanned';
  plan: {
    transport: Transport | null;
    participants: number;
    vehicles: number;
    cost: number;
    groupPays: number;
    perHead: number;
    auto: boolean;
    clashes: number;
  } | null;
  /** Final once decided, provisional before. */
  prescriptions: TripPrescriptions;
  options: TripOptionView[];
  guestSeats: number;
  ticketPrice: number;
  groupSize: number;
  /** Headcount proposed for a new plan. */
  suggested: number;
  /** Why the plan cannot be edited, null = editable. */
  lockedReason: 'role' | 'banned' | 'departed' | 'tooFar' | 'locked' | null;
  /** What he may do with the plan of this trip, and who sees to it when it is not him. */
  access: PartRight;
  owner: OwnerRef | null;
  daysLeft: number;
  /** The protagonist himself: whether he goes, what it costs him, what could keep him away. */
  own: { attend: boolean; cost: number; commitment: { kind: Commitment; risk: number } };
}

export interface TripHistoryView {
  matchId: string;
  date: string;
  opponentId: string;
  opponentName: string;
  transport: Transport | null;
  participants: number;
  status: 'done' | 'banned' | 'cancelled';
  bannedBy: TripBan | null;
  paidByGroup: number;
  reputation: number;
  hospitality: string[];
  clashes: { id: string; resolution: ClashResolution }[];
}

export interface TripsView {
  matches: TripMatchView[];
  history: TripHistoryView[];
  treasury: number;
  personalMoney: number;
  hasGroup: boolean;
}

export function getTripsView(world: World, data: GameData): TripsView {
  const cfg = data.balance.trips;
  const group = plannerGroup(world);
  const p = getProtagonist(world);
  const matches: TripMatchView[] = [];
  for (const { match, opponentId } of upcomingAway(world, 4)) {
    const travel = world.matchdayPlans[match.id]?.travel ?? null;
    const km = Math.round(clubDistanceKm(data, world.followedClubId, opponentId));
    const sea = crossesSea(data, world.followedClubId, opponentId);
    const prescriptions =
      travel?.prescriptions ?? computePrescriptions(world, data, group, match.id, opponentId, false);
    const suggested = group ? defaultParticipants(world, data, group, opponentId, prescriptions.share) : 0;
    const people = travel && travel.participants > 0 ? travel.participants : suggested;
    const options: TripOptionView[] = TRANSPORTS.map((kind) => {
      const t = cfg.transports[kind];
      const q = quote(world, data, kind, opponentId, people);
      return {
        transport: kind,
        block: transportBlock(data, kind, km, sea),
        capacity: t.capacity * t.maxUnits,
        max: group ? maxParticipants(world, data, group, kind, opponentId, prescriptions) : 0,
        cost: q.cost,
        groupPays: q.groupPays,
        perHead: q.perHead,
        vehicles: q.vehicles,
        tiredness: travelMark(data, kind, km).tiredness,
      };
    });
    const daysLeft = daysBetween(world.date, match.date);
    const status: TripMatchView['status'] = travel ? travel.status : 'unplanned';
    const access = partRight(world, data, 'trip', match.id);
    let lockedReason: TripMatchView['lockedReason'] = null;
    if (travel?.status === 'banned') lockedReason = 'banned';
    else if (travel?.status === 'departed' || travel?.status === 'done') lockedReason = 'departed';
    else if (world.matchdayPlans[match.id]?.prematch) lockedReason = 'locked';
    else if (!travel || daysLeft > cfg.plan.horizonDays) lockedReason = 'tooFar';
    else if (!canEdit(access)) lockedReason = 'role';
    matches.push({
      matchId: match.id,
      date: match.date,
      kickoff: match.kickoff,
      opponentId,
      opponentName: clubDef(data, opponentId).name,
      km,
      weather: matchWeatherView(world, data, match),
      rivalry: getRivalry(world, data, world.followedClubId, opponentId).type,
      status,
      plan: travel
        ? {
            transport: travel.transport,
            participants: travel.participants,
            vehicles: travel.vehicles,
            cost: travel.cost,
            groupPays:
              travel.status === 'departed' || travel.status === 'done' || !travel.transport
                ? travel.paid
                : quote(world, data, travel.transport, opponentId, travel.participants).groupPays,
            perHead:
              travel.status === 'planned' && travel.transport
                ? quote(world, data, travel.transport, opponentId, travel.participants).perHead
                : travel.perHead,
            auto: travel.auto,
            clashes: travel.clashIds.length,
          }
        : null,
      prescriptions,
      options,
      guestSeats: guestSeats(world, data, opponentId),
      ticketPrice: ticketPrice(world, data, opponentId),
      groupSize: group ? groupSize(group) : 0,
      suggested,
      lockedReason,
      access,
      owner: access === 'direct' ? null : ownerView(world, data, 'trip'),
      daysLeft,
      own: {
        attend: plansToAttend(world, p, match),
        cost: matchCost(world, data, p, match),
        commitment: commitmentIn(data, p, matchSlot(data, match.date, match.kickoff)),
      },
    });
  }
  const resolutions = new Map(world.clashes.history.map((c) => [c.id, c.resolution]));
  const history: TripHistoryView[] = [...world.trips.history].reverse().map((r) => ({
    matchId: r.matchId,
    date: r.date,
    opponentId: r.destinationClubId,
    opponentName: clubDef(data, r.destinationClubId).name,
    // Of a banned trip the record keeps the plan, but nobody left.
    transport: r.status === 'banned' ? null : r.transport,
    participants: r.status === 'banned' ? 0 : r.participants,
    status: r.status,
    bannedBy: r.bannedBy,
    paidByGroup: r.paidByGroup,
    reputation: r.reputation,
    hospitality: r.hospitality.map((id) => clubDef(data, id).name),
    clashes: r.clashIds.flatMap((id) => {
      const resolution = resolutions.get(id);
      return resolution ? [{ id, resolution }] : [];
    }),
  }));
  return {
    matches,
    history,
    treasury: group ? Math.round(group.treasury) : 0,
    personalMoney: Math.round(getProtagonist(world).personalMoney),
    hasGroup: group !== null,
  };
}
