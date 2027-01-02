/**
 * Group (sez. 12), stored in world.groups. Only the followed club's curva has
 * detailed groups (with Member records, decision A); the other clubs' groups
 * are AggregateGroup entries of their Fanbase (sim/curva/types.ts).
 *
 * Derived, not stored: leader (roles['group-leader'][0]) and board (members with
 * a level >= 4 role); use sim/group/queries.ts helpers.
 *
 * Create groups ONLY with createGroup() (sim/group/create.ts): it fills every field.
 * M5: inventory (sim/group/inventory.ts), historic banner (pezza) and captured banners.
 * M8: headquarters (sim/group/hq.ts), wear of the equipment (sim/group/equipmentMoves.ts), merchandise, collections
 * and parties (sim/economy/merch.ts, fundraising.ts), the accounts (sim/economy/accounts.ts). Still to come (later phases): sections.
 */
import type { LedgerMonth, LedgerSeason } from '@/sim/economy/ledger';
import type { GameDate } from '@/core/date';
import type { Equipment } from '@/data/schemas/equipmentBalance';
import type { HqLevel } from '@/data/schemas/hqBalance';
import type { Merch } from '@/data/schemas/merchBalance';
import type { ItemStorage } from '@/data/schemas/itemsBalance';
import type { Ideology } from '@/data/schemas/people';
import type { BannedState } from '@/sim/law/banned';
import type { HonourState } from './honour';
import type { SolidarityState } from './solidarity';
import type { DealingsState } from '@/sim/economy/dealings';

export type { ItemStorage };

type ID = string;

export interface GroupStats {
  respect: number;
  reputation: number;
  publicImage: number;
  cohesion: number;
  heat: number;
}

/** The place it rents. Change it only through sim/group/hqMoves.ts. */
export interface Headquarters {
  level: HqLevel;
  /** Rent it could not pay (euro): asked for again with the next one, too much of it and the place is lost. */
  owed: number;
}

export const newHq = (level: HqLevel): Headquarters => ({ level, owed: 0 });

/**
 * A stack of material in the group stock (sez. 12, 18.5, 27). One stack per (type, storage):
 * id = `${type}@${storage}`. Stats are copied from balance items.json types when the stack
 * is created. Illegal items are abstract game objects only (sez. 3).
 * Change stocks only through sim/group/inventory.ts.
 */
export interface Item {
  id: ID;
  /** Key of balance items.json `types`. Labels: item.type.<type>. */
  type: string;
  illegal: boolean;
  impact: number;
  searchRisk: number;
  heatOnUse: number;
  quantity: number;
  /** 'hq' needs group.hq; without one everything is kept at members' homes (riskier on searches). */
  storage: ItemStorage;
}

/** Pieces on their way to the group, already paid. */
export interface MerchOrder {
  type: Merch;
  pieces: number;
  arrivesOn: GameDate;
}

/** Scarves, hoodies, T-shirts and stickers. Change them only through sim/economy/merchMoves.ts. */
export interface MerchState {
  /** Pieces of this season, and those left from the last one. */
  stock: Record<Merch, number>;
  old: Record<Merch, number>;
  /** Sold this season. */
  sold: Record<Merch, number>;
  /** Share of those who would like one and have none, 0-1. */
  appetite: Record<Merch, number>;
  /** Sorted by date. */
  orders: MerchOrder[];
}

/** Money of the cash box in somebody's pocket. */
export interface Shortfall {
  memberId: ID;
  name: string;
  amount: number;
  /** Day of the last time. */
  lastOn: GameDate;
}

/** kept: found out, and only who decided knows. A leader who covers somebody without telling the protagonist leaves 'nothing'. */
export type CheckOutcome = 'nothing' | 'found' | 'kept';

/** The cash box and who keeps it. Change them only through sim/economy/accountsMoves.ts. */
export interface Accounts {
  /** What the members have noticed, 0-100. */
  voices: number;
  /** Not found out yet: nobody in the game knows, the screens never show it. */
  taken: Shortfall[];
  /** Knows he is watched. */
  scared: { memberId: ID; until: GameDate } | null;
  /** The check going on. */
  check: { byId: ID; dueOn: GameDate } | null;
  lastCheck: { on: GameDate; byId: ID; noReceipt: number; outcome: CheckOutcome } | null;
  /** Found out, the answer is still to come. */
  caught: Shortfall | null;
  repaying: { memberId: ID; name: string; left: number; rate: number; since: GameDate }[];
  /** Found out and kept quiet by `byId`: one for each thief. */
  covered: (Shortfall & { byId: ID; since: GameDate })[];
  /** Cannot be the treasurer any more, not even if they leave and come back. */
  barred: ID[];
}

/** Collections and parties. Change them only through sim/economy/fundraisingMoves.ts. */
export interface Fundraising {
  /** Last day of each. */
  collectionOn: GameDate | null;
  partyOn: GameDate | null;
  /** Did few come to the last one? */
  partyFlop: boolean;
  /** The one to come, already paid. boost: share of the group that events add or take. */
  party: { date: GameDate; boost: number } | null;
}

/** Who holds a pezza taken from its group. groupId null = aggregate group without id match. */
export interface BannerHolder {
  clubId: ID;
  groupId: ID | null;
  groupName: string;
}

/**
 * The pezza (sez. 12): 'held' by the group, 'lost' for good: taken and burned, the group ends the
 * same day (sim/banners). 'captured' (holder set) is only in games from before that rule.
 */
export interface HistoricBanner {
  state: 'held' | 'lost' | 'captured';
  holder: BannerHolder | null;
  /** Date of the last state change (null = always held). */
  since: GameDate | null;
}

/** A pezza taken from another group: a trophy (sez. 12). */
export interface CapturedBanner {
  fromClubId: ID;
  /** AggregateGroup / Group id of the owner. */
  fromGroupId: ID;
  groupName: string;
  capturedOn: GameDate;
  /** Missing: it still hangs in the place of the group (sim/banners). */
  burnedOn?: GameDate;
}

/** Last computed cohesion terms, 0-100 each (balance group.cohesion), for the UI. */
export interface CohesionTerms {
  relations: number;
  results: number;
  morale: number;
  factions: number;
  ideology: number;
  /** Points the meeting room of the hq adds to the target. */
  meetingRoom: number;
  /** Points its honour adds or takes away; missing = none. */
  honour?: number;
  target: number;
}

/** Leader's push on the group line (sim/ideology/group.ts pushGroupIdeology); decays monthly. */
export interface IdeologyPush {
  position: number;
  intensity: number;
  lastOn: GameDate | null;
}

export interface Group {
  id: ID;
  clubId: ID;
  name: string;
  founded: number;
  /** Day it was born, for the groups born in this career; null: it was there before. */
  foundedOn: GameDate | null;
  colors: [string, string];
  memberIds: ID[];
  /** roleId -> holders (member ids). Maintained by sim/career/roles.ts assignRole/removeRole. */
  roles: Record<string, ID[]>;
  stats: GroupStats;
  hq: Headquarters | null;
  /** Last day it took, changed, gave up or lost its place in this career. */
  hqChangedOn: GameDate | null;
  /** Last day the leader said no to a place the protagonist proposed. */
  hqRefusedOn: GameDate | null;
  /** Card holders without a Member record (decision A). Total size = memberIds.length + baseMembers. */
  baseMembers: number;
  /** Cassa del gruppo (euro, sez. 21). */
  treasury: number;
  /** Cassa legale (euro, sez. 21). */
  legalFund: number;
  /** What moved in the two funds, month by month and season by season, oldest first (sim/economy/ledger.ts). */
  ledger: LedgerMonth[];
  ledgerSeasons: LedgerSeason[];
  /** sez. 14.1: derived monthly from influential members and history (sim/ideology/group.ts). */
  ideology: Ideology;
  /** Continuous position -2..2 behind ideology.axis (symmetric rounding). */
  ideologyPosition: number;
  ideologyPush: IdeologyPush;
  /** world.factions ids of this group, strongest first (sim/group/factions.ts). */
  factionIds: ID[];
  /** Max pairwise faction tension, 0-100. */
  factionTension: number;
  cohesionTerms: CohesionTerms | null;
  /** Group this one split from (null = original group). */
  splitFrom: ID | null;
  lastSplitOn: GameDate | null;
  /** Last June assembly. */
  lastAssemblyOn: GameDate | null;
  /** Set when the group dissolves (no members left); dissolved groups are skipped by every system. */
  dissolvedOn: GameDate | null;
  /** Material stock (M5). Sorted by id. */
  inventory: Item[];
  /** Flags, drums and megaphones: how far the next one of each is from breaking, 0-1. */
  wear: Record<Equipment, number>;
  /** Last day the protagonist was told that his leader could not buy what is missing. */
  equipmentToldOn: GameDate | null;
  merch: MerchState;
  fundraising: Fundraising;
  accounts: Accounts;
  historicBanner: HistoricBanner;
  capturedBanners: CapturedBanner[];
  /** What a faction asks, and the last day one did (not in the older saves). */
  demand?: FactionDemand | null;
  lastDemandOn?: GameDate;
  /** How it behaves towards the others (sim/group/honour.ts, its only writer). Missing = 50. */
  honour?: HonourState;
  /** What it does for its members with a DASPO (sim/law/bannedMoves.ts, its only writer). Missing = nothing yet, nobody forgotten. */
  banned?: BannedState;
  /** People outside the curva it has helped (sim/group/solidarity.ts, its only writer). Missing = never an occasion. */
  solidarity?: SolidarityState;
  /** Money from people outside the curva (sim/economy/dealingsMoves.ts, its only writer). Missing = nobody was ever answered. */
  dealings?: DealingsState;
}

/** Labels: faction.kind.<kind>. */
export const FACTION_KINDS = ['oldGuard', 'youth', 'ideological', 'circle'] as const;
export type FactionKind = (typeof FACTION_KINDS)[number];

/** Emergent faction (sez. 11), stored in world.factions. Recomputed monthly, never daily. */
export interface Faction {
  id: ID;
  groupId: ID;
  kind: FactionKind;
  /** Most influential member. */
  leaderId: ID;
  memberIds: ID[];
  /** Share of the group's influence held by the faction, 0-1. */
  strength: number;
  meanAge: number;
  /** Intensity-weighted mean position (-2..2) and mean intensity of the members. */
  ideologyPosition: number;
  ideologyIntensity: number;
  /** Mean relation between members of the faction. */
  internalRelation: number;
  formedOn: GameDate;
  /** How it takes the line of the group, -3..3 (sim/group/demands.ts). Missing = 0. */
  mood?: number;
}

/** Labels: groupUi.mood.<mood>. */
export type FactionMood = 'hostile' | 'unhappy' | 'calm' | 'pleased';

export const DEMAND_KINDS = ['voice', 'calm', 'bold', 'funds'] as const;
export type DemandKind = (typeof DEMAND_KINDS)[number];

/** What a faction has asked, waiting for an answer in the inbox. */
export interface FactionDemand {
  id: ID;
  factionId: ID;
  kind: DemandKind;
  /** Euro asked (funds only). */
  cost: number;
  askedOn: GameDate;
  expiresOn: GameDate;
  messageId: ID;
}
