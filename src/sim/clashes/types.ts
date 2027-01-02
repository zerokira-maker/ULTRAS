/**
 * Clashes (scontri, sez. 18), stored in world.clashes: decisions waiting for the
 * protagonist and a short history of resolved clashes. Plain JSON.
 *
 * Lifecycle (open.ts -> decision.ts -> resolve.ts -> consequences.ts):
 *   openClash()  builds the context, takes the leader's choice if the protagonist does not
 *                decide, and either resolves at once or opens a decision (inbox kind 'decision',
 *                refId = clash id, answered through the usual resolveDecision command).
 *   stages       'group'  the protagonist chooses for the group (level >= decision.groupLevel)
 *                'stance' the protagonist chooses his own behaviour in the fight (lower levels)
 *                'loot'   keep or throw away the illegal items taken (decision.lootLevel)
 */
import type { GameDate } from '@/core/date';
import type {
  ClashGroupChoice,
  ClashFactor,
  ClashOutcome,
  ClashPhase,
  ClashPlace,
  ClashResolution,
  ClashStance,
} from '@/data/schemas/clashesBalance';
import type { HonourKind } from '@/data/schemas/honourBalance';

type ID = string;

export type { ClashFactor, ClashPhase, ClashGroupChoice, ClashOutcome, ClashPlace, ClashResolution, ClashStance };

/** Where it happens for our side: our city, theirs, elsewhere (terrain modifier). */
export type ClashGround = 'home' | 'away' | 'neutral';

/** A fanbase of another club that can come to help. */
export interface ClashAlly {
  clubId: ID;
  numbers: number;
}

/** Everything fixed when the clash opens. */
export interface ClashContext {
  place: ClashPlace;
  ground: ClashGround;
  /** Opponent fanbase (club id). */
  opponentClubId: ID;
  /** Group of the followed curva involved. */
  groupId: ID;
  matchId: ID | null;
  /** Headcounts on each side (records + base members). */
  ownNumbers: number;
  opponentNumbers: number;
  escort: boolean;
  /** They ambush us: surprise on their side, no ambush choice for us. */
  ambushed: boolean;
  /** We can set an ambush (known route, planned meeting). */
  canAmbush: boolean;
  /** We found the chance ourselves (home ambush): no talks or retreat, we may just let them pass. */
  opportunity?: boolean;
  /** The pezza is with the group: it can be lost. */
  pezzaPresent: boolean;
  protagonistPresent: boolean;
  /** Material the group has with it (item id -> units): clash items raise power, any can be lost. */
  items: Record<ID, number>;
  /** Who can come from other clubs, fixed here so that messages and fight agree. */
  allies?: ClashAlly[];
  /** We have gone to help `allies` in a fight of theirs (sim/rivals/allyCall.ts): they are in it whatever we choose. */
  joint?: boolean;
  /** What the way there did to our people (sim/trips/character.ts): points of morale and cohesion. */
  travel?: { morale: number; cohesion: number };
}

/** How a phase went (phases.ts). `value`: our side above zero. The police end the clash in the phase they arrive. */
export interface ClashPhaseResult {
  phase: ClashPhase;
  side: 'own' | 'opponent' | 'even' | 'police';
  value: number;
  reason: ClashFactor | 'even' | 'chance' | 'tired' | 'police';
}

export interface LootEntry {
  type: string;
  quantity: number;
}

export type ClashStage = 'group' | 'stance' | 'loot';

/** A clash waiting for the protagonist. */
export interface PendingClash {
  id: ID;
  stage: ClashStage;
  openedOn: GameDate;
  expiresOn: GameDate;
  /** Inbox message of the current stage. */
  messageId: ID;
  context: ClashContext;
  /** Leader's choice (stance stage) or the protagonist's (after the group stage). */
  groupChoice: ClashGroupChoice | null;
  /** Stance stage: the fight is decided; true = we were caught unready (failed avoid). */
  caughtOff: boolean;
  /** Stage 'loot': the result is known, only the illegal loot is waiting. */
  record: ClashRecord | null;
  loot: LootEntry[];
}

export interface ProtagonistClashResult {
  stance: ClashStance;
  injuredUntil: GameDate | null;
  stopped: boolean;
  arrested: boolean;
  daspoMonths: number | null;
  respect: number;
}

/** A resolved clash (world.clashes.history). Labels: clash.resolution.<resolution>. */
export interface ClashRecord {
  id: ID;
  date: GameDate;
  context: ClashContext;
  groupChoice: ClashGroupChoice;
  resolution: ClashResolution;
  ownPower: number;
  opponentPower: number;
  /** Chance of a good outcome before the noise (win or better), 0-1. */
  odds: number;
  injured: number;
  stopped: number;
  arrested: number;
  /** Detailed members hurt / arrested (ids), protagonist excluded. */
  injuredIds: ID[];
  arrestedIds: ID[];
  protagonist: ProtagonistClashResult | null;
  /** Own material lost (carried items). */
  lost: LootEntry[];
  /** Loot taken: kept (legal material always) and thrown away. */
  loot: LootEntry[];
  lootDiscarded: LootEntry[];
  pezzaLost: boolean;
  /** Their pezza taken. */
  pezzaTaken: boolean;
  respect: number;
  reputation: number;
  heat: number;
  rivalryDelta: number;
  /** How the fight went, phase by phase. Not there in the clashes of older saves and where nobody fought. */
  phases?: ClashPhaseResult[];
  /** What it did to the honour of our group and why (sim/group/honour.ts). Missing: nothing to say. */
  honour?: { kind: HonourKind; delta: number };
}

export interface ClashesState {
  pending: PendingClash[];
  /** Newest last, at most balance clashes.maxHistory. */
  history: ClashRecord[];
}

export function emptyClashesState(): ClashesState {
  return { pending: [], history: [] };
}
