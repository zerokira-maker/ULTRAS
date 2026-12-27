/**
 * Away trips (sez. 17). State and types; the rules are in prescriptions.ts, plan.ts,
 * journey.ts and system.ts of this folder.
 *
 * Where the state lives:
 *   MatchdayPlan.travel (sim/support/types.ts)  the TripPlan of an away match (created by the group
 *                                                a few days before, editable by level >= trips.plan.minLevel)
 *   world.trips                                  the short history of finished trips
 *
 * Lifecycle (TripPlan.status): planned -> departed (match day, onDayStart) -> done (match played,
 * return leg and attendance settled). 'banned' (questura total ban) and 'cancelled' (no transport
 * chosen, or the treasury could not pay) end it at once.
 */
import type { GameDate } from '@/core/date';
import type { MeasureKind } from '@/data/schemas/politicsBalance';
import { TRANSPORT_KINDS } from '@/data/schemas/tripsBalance';

type ID = string;

/** Labels: trip.transport.<kind>. Costs, capacity and risks: balance/trips.json. */
export const TRANSPORTS = TRANSPORT_KINDS;
export type Transport = (typeof TRANSPORTS)[number];

/** Who forbids a trip: the questura for that match, or a measure of the government for all of its kind. */
export type TripBan = 'questura' | MeasureKind;

/** A measure that weighs on a trip (sim/politics/measures.ts). */
export interface TripMeasure {
  kind: MeasureKind;
  /** Last day it is in force. */
  until: GameDate;
}

/** Questura prescriptions for a trip (sez. 17), and what the government has decided for everybody. */
export interface TripPrescriptions {
  /** Trip forbidden (total ban). */
  banned: boolean;
  /** Null when it is not. */
  bannedBy: TripBan | null;
  /** Measures that forbid it or let fewer people travel. */
  measures: TripMeasure[];
  /** Factor of the measures on the people who can travel. */
  share: number;
  /** Residents ban: only a share of the participants is allowed (balance prescriptions.residentsFactor). */
  residentsBan: boolean;
  escort: boolean;
  mandatoryRoute: boolean;
  /** Fixed arrival / departure times. */
  fixedSchedule: boolean;
  /** false = provisional (not decided yet): the questura decides decideDays before the match. */
  decided: boolean;
}

export const TRIP_STATUSES = ['planned', 'departed', 'done', 'banned', 'cancelled'] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

/** Plan of an away trip (MatchdayPlan.travel). */
export interface TripPlan {
  transport: Transport | null;
  /** Group members travelling (records + base members). */
  participants: number;
  /** Vehicles (unit pricing) or 1. */
  vehicles: number;
  /** Euro: total transport cost. The group treasury pays `groupShare` of it at departure. */
  cost: number;
  /** Euro: what each traveller pays himself (away ticket + his share of the transport). */
  perHead: number;
  /** Distance to the host city. */
  km: number;
  prescriptions: TripPrescriptions;
  /** true = the default plan of the group, nobody edited it. */
  auto: boolean;
  status: TripStatus;
  /** Clash ids opened on the way (world.clashes). */
  clashIds: ID[];
  /** Fanbases that hosted or helped us on the way. */
  hospitality: ID[];
  /** Euro the group treasury paid at departure. */
  paid: number;
}

/** A finished trip (world.trips.history). */
export interface TripRecord {
  matchId: ID;
  date: GameDate;
  destinationClubId: ID;
  transport: Transport | null;
  participants: number;
  status: Exclude<TripStatus, 'planned' | 'departed'>;
  bannedBy: TripBan | null;
  /** Euro paid by the group treasury. */
  paidByGroup: number;
  /** Clash ids opened on the way. */
  clashIds: ID[];
  /** Fanbases that hosted or helped us on the way. */
  hospitality: ID[];
  /** National reputation gained. */
  reputation: number;
}

export interface TripsState {
  /** Newest last, capped by balance trips.maxHistory. */
  history: TripRecord[];
}

export function emptyTripsState(): TripsState {
  return { history: [] };
}
