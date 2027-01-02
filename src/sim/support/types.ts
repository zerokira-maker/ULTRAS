/**
 * Matchday state (sez. 16, 20, 27): the match plan of the followed club
 * (world.matchdayPlans, one entry per match) and the live curva panel state
 * (LiveMatchState.panel). Plain JSON, saved with the game.
 *
 * Lifecycle of a plan: created on the first edit (updateMatchdayPlan) -> sealed at
 * kick-off (prematch: choreography result, gate checks, cost paid) -> `live`
 * summary written when the match is recorded -> settled the same day (consequences
 * applied) -> pruned weeks later.
 */
import type { GameDate } from '@/core/date';
import type { RngState } from '@/core/rng';
import type { ClosureChoice } from '@/sim/club/types';
import type { Deed, MatchPart } from '@/data/schemas/powersBalance';
import type { Pace, StandKind, StandMoment } from '@/data/schemas/matchdayBalance';
import type { RivalryType } from '@/sim/rivals/types';
import type { TripPlan } from '@/sim/trips/types';
import type {
  BannerTopic,
  PanelAction,
  PanelIncident,
  ProtestType,
} from '@/data/schemas/matchdayBalance';

type ID = string;

export type { BannerTopic, PanelAction, PanelIncident, ProtestType };

export const ASSIGNMENT_ROLES = ['flagWavers', 'drummers', 'stewards'] as const;
export type AssignmentRole = (typeof ASSIGNMENT_ROLES)[number];

export const ARRIVALS = ['early', 'normal', 'late'] as const;
export type Arrival = (typeof ARRIVALS)[number];

/**
 * A banner of the plan. kind 'group' = the group's historic banner (pezza),
 * 'message' = free text with a topic (checked by the filter, banners.ts).
 */
export interface BannerEntry {
  id: ID;
  kind: 'group' | 'message';
  /** Message banners only. */
  text: string | null;
  topic: BannerTopic | null;
}

/** Reserved for the future choreography editor (sez. 20.1, 30.3): stored, not used yet. */
export interface ChoreographyCustom {
  design: string | null;
  colours: [string, string] | null;
  text: string | null;
}

export type ChoreographyResult = 'success' | 'partial' | 'failed';
export type ChoreographyCause = 'ok' | 'denied' | 'confiscated' | 'weather' | 'staff' | 'preparation' | 'materials';

export interface ChoreographyOutcome {
  id: ID;
  result: ChoreographyResult;
  cause: ChoreographyCause;
  /** quality * result factor, 0-1: IT choreography term = def.itImpact * strength. */
  strength: number;
  /** Euro actually spent. */
  paid: number;
  /** M8: euro paid by the groups that share it (sim/curva/spending.ts). Absent: nobody did. */
  partnersPaid?: number;
}

export interface BannerOutcome {
  entryId: ID;
  shown: boolean;
}

/** A carried stack after the gate check (sim/support/carried.ts). */
export interface CarriedOutcome {
  itemId: ID;
  type: string;
  /** Units brought (capped by the stock at kick-off). */
  quantity: number;
  /** Stopped at the gate: the units are lost. */
  confiscated: boolean;
}

/** Sealed at kick-off (resolvePrematch). */
export interface PrematchOutcome {
  choreography: ChoreographyOutcome | null;
  banners: BannerOutcome[];
  /** Part of the curva missed the start (gate delay). */
  delayed: boolean;
  /** Chants of the setlist, copied (the plan is locked from now on). */
  setlist: ID[];
  /** M5: material brought to the match, after the gate check (sorted by item id). */
  carried: CarriedOutcome[];
  /** M7: the sector was closed, and where the curva was (sim/club/sector.ts). Absent: open. */
  closed?: ClosureChoice;
  /** M8: the trip was forbidden, nobody of ours was there. Absent: it was not. */
  banned?: true;
}

/** What the panel did during the match, kept after it ends. */
export interface LivePanelSummary {
  /** How many times, orders of the curva and what the protagonist did himself. */
  actions: Partial<Record<PanelAction | Deed, number>>;
  incidents: Partial<Record<PanelIncident, number>>;
  chantsUsed: ID[];
  /** Improvised banners that reached the pitch side. */
  banners: { text: string; topic: BannerTopic; shown: boolean }[];
  protestPoints: number;
  pyroUsed: number;
  /** M5: units of carried items used (item id -> units), removed from the stock at the settlement. */
  itemsUsed: Record<ID, number>;
  /** Independent sanction risks (0-1 each) collected in the match. */
  sanctionRisks: number[];
  heat: number;
  /** Highest tension reached (0-100). */
  peakTension: number;
}

/** Plan of one followed-club match. */
export interface MatchdayPlan {
  matchId: ID;
  /** Last edit. */
  updatedOn: GameDate;
  choreographyId: ID | null;
  /** Day the choreography was chosen (preparation time counts from here). */
  choreographySetOn: GameDate | null;
  /**
   * M8: who had the last word on the choreography, the leader (sim/support/leaderPlan.ts) or the
   * protagonist (also when he takes it away). Once it is there, the leader does nothing more.
   */
  choreographyBy?: ID;
  choreographyCustom: ChoreographyCustom;
  /** Chant ids in singing order. */
  chantSetlist: ID[];
  banners: BannerEntry[];
  /** Member ids per slot. */
  assignments: Record<AssignmentRole, ID[]>;
  protest: ProtestType | null;
  /** M7: the leader who wrote `protest` for a campaign (sim/club/npc.ts): he does it once a match. */
  protestBy?: ID;
  /** What the protagonist asked to see to for this match, and the answer (sim/career/powers.ts). Missing: nothing. */
  asked?: Partial<Record<MatchPart, boolean>>;
  arrival: Arrival;
  /** M5: material brought to the match (item id of the group stock -> units). setCarried command. */
  carried: Record<ID, number>;
  /** M8: `carried` says also which flags, drums and megaphones; else as many as serve (brought.ts). */
  equipmentChosen: boolean;
  /** M5: away trip plan (sim/trips, Sonnet). null = no trip planned / home match. */
  travel: TripPlan | null;
  prematch: PrematchOutcome | null;
  live: LivePanelSummary | null;
  /** Consequences applied (post-match). */
  settled: boolean;
}

/** Everything the live panel needs, decided before kick-off. Part of LiveSideSetup of the followed side. */
export interface PanelSetup {
  side: 'home' | 'away';
  setlist: ID[];
  /** 0-1 strength of the choreography that can be launched (0 = none / failed). */
  choreographyStrength: number;
  choreographyId: ID | null;
  /** Planned protest (starts at kick-off). */
  protest: ProtestType | null;
  /** M7: factor on the barometer of the planned protest when the whole curva joins. Missing: 1. */
  protestLevel?: number;
  /** 0-1 coverage x skill of the assigned flag wavers / stewards. */
  flagSkill: number;
  /** M8: flags in the stand. */
  flags: number;
  stewardCover: number;
  /** Gate delay: a start penalty. */
  delayed: boolean;
  /** M5: carried items that passed the gate and can be used by the 'pyro' action, in order of use. */
  items: PanelItem[];
  /** M8: factor of the measures of the government on the risk and the attention of pyro. */
  pyroFactor: number;
  /** M8: the away fans are kept out: nobody to answer or to provoke. */
  alone?: true;
  /** Relation with the other fanbase at kick-off. Missing (saved before it): neutral. */
  rivalry?: RivalryType;
  /** Orders that are not his to give: the others give them. Missing: none. */
  byOthers?: PanelAction[];
}

/** A pyro-usable stack available to the live panel (copied stats: the stock may change later). */
export interface PanelItem {
  itemId: ID;
  type: string;
  quantity: number;
  impact: number;
  heatOnUse: number;
}

/** Live curva panel of the followed side (LiveMatchState.panel). */
export interface PanelState {
  /** Dedicated stream (match seed + salt): intervening never shifts the match stream. */
  rng: RngState;
  side: 'home' | 'away';
  setup: PanelSetup;
  /** Next setlist position. */
  setlistIndex: number;
  /** minutesPlayed at which each action is available again. */
  cooldowns: Partial<Record<PanelAction | Deed, number>>;
  /** 0-100. */
  tension: number;
  choreographyLaunched: boolean;
  /** minutesPlayed until which a rival chant is being sung (null = none). */
  rivalChantUntil: number | null;
  answered: boolean;
  /** Active protest: type and the minutesPlayed it ends. */
  protest: { type: ProtestType; until: number } | null;
  summary: LivePanelSummary;
  /** How the stand takes things (stand.ts). All optional: a match saved before them goes on. */
  pace?: Pace;
  /** What was done in the last minutes: chant id or action, and the minutesPlayed. */
  done?: { what: string; kind: StandKind; at: number }[];
  /** Last goal, and the score already looked at. */
  goal?: { own: boolean; at: number };
  seen?: [number, number];
  /** Last event (seq) of the match the tension has already felt. Missing: start from now. */
  felt?: number;
  /** How the last thing the protagonist did or ordered went, and why. */
  last?: StandResult;
}

export interface StandReason {
  key:
    | StandMoment | 'again' | 'together' | 'allTogether' | 'tired' | 'spent' | 'kept' | 'warm' | 'hot' | Pace
    /** Causes that come from the action itself. */
    | 'known' | 'unknown' | 'fewFlags' | 'stopped' | 'failed' | 'refused' | 'rested' | 'calmed' | 'protested' | 'full';
  good: boolean;
}

export interface StandResult {
  action: PanelAction | Deed;
  chantId: ID | null;
  outcome: 'ok' | 'failed' | 'refused';
  minute: number;
  /** Barometer points it really moved. */
  gained: number;
  verdict: 'good' | 'fair' | 'poor';
  /** Strongest first. */
  reasons: StandReason[];
  /** What the team got from it. */
  team: 'lit' | 'broke' | null;
}
