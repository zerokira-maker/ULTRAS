/**
 * The World is the whole simulation state: plain JSON-serializable data only
 * (no classes, no functions, no Map/Set), mutated in place by the systems and
 * saved as-is. Keep it that way: the save system clones and hashes it.
 *
 * M0: engine fields. M1: football (followedClubId, clubs, footballers, football;
 * types in sim/football/types.ts). M2: people (members, protagonistId, groups;
 * sim/members, sim/group), news, flags, events (sim/events), textMemory (core/text).
 * M4a: liveMatch, matchReports (sim/football/liveTypes.ts).
 * M4b: matchdayPlans, chantKnowledge (sim/support/types.ts).
 * M5: rivalries (sim/rivals), clashes (sim/clashes), law (sim/law), trips (sim/trips).
 * M11: movement, truces (optional).
 * M7: diplomacy, curva, clubAffairs (optional, filled by their system), media (sim/media).
 * Later phases add the domain state from
 * CLAUDE.md sez. 27 as top-level fields (leagues, clubs, fanbases, groups,
 * members, protagonistId, rivalries, politics, news...). Every new field needs:
 * a default in createWorld() and a new CURRENT_SAVE_VERSION (src/save/version.ts).
 */
import { Rng, normalizeSeed, type RngState } from './rng';
import { addDays, parseDate, type GameDate } from './date';
import type { InterruptSettings } from './interrupts';
import type { Gender } from '@/data/schemas/people';
import type { AutosaveFrequency } from '@/data/schemas/balance';
import type { GameData } from '@/data/loader';
import type { ClubState, Footballer, FootballState } from '@/sim/football/types';
import type { LiveMatchState, MatchReport } from '@/sim/football/liveTypes';
import { emptyFootballState, generateFootballWorld } from '@/sim/football/worldgen';
import type { FormerMember, Member } from '@/sim/members/types';
import type { Faction, Group } from '@/sim/group/types';
import type { PetState } from '@/sim/group/pet';
import type { RelationEdge } from '@/sim/members/relations';
import type { Fanbase } from '@/sim/curva/types';
import type { MatchdayPlan } from '@/sim/support/types';
import type { NewsItem } from '@/sim/media/news';
import { createMedia, emptyMediaState } from '@/sim/media/state';
import type { MediaState } from '@/sim/media/types';
import { emptyEventsState, type EventsState } from '@/sim/events/types';
import { generatePeopleWorld, type ProtagonistSetup } from '@/sim/career/setup';
import type { DiplomacyState, Rivalry, TrucesState } from '@/sim/rivals/types';
import type { MovementState } from '@/sim/movement/types';
import type { VenturesState } from '@/sim/ventures/types';
import type { ClubAffairs } from '@/sim/club/types';
import type { BannersState } from '@/sim/banners/types';
import type { CurvaState } from '@/sim/curva/types';
import { seedRivalries } from '@/sim/rivals/relations';
import { emptyClashesState, type ClashesState } from '@/sim/clashes/types';
import { emptyLawState, type LawState } from '@/sim/law/types';
import { emptyPoliticsState, type PoliticsState } from '@/sim/politics/types';
import { emptyGoalsState, type GoalsState } from '@/sim/goals/types';
import { emptyTripsState, type TripsState } from '@/sim/trips/types';

export type ID = string;

/** Interpolation values for i18n templates ({member}, {club}, {minute}...). */
export type TextParams = Record<string, string | number>;

/** Labels: inbox.kind.<kind>. */
export const INBOX_KINDS = ['info', 'news', 'decision', 'task'] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];

/** A character a message names: the UI turns the name into a link to the profile. */
export interface MessagePerson {
  id: ID;
  name: string;
  /** Group of the member today. Added by the snapshot, never stored. */
  groupId?: ID | null;
  /** The link opens the former member's card. Added by the snapshot, never stored. */
  former?: boolean;
  /** For the face, of who can still be found. Added by the snapshot, never stored. */
  look?: { age: number; gender: Gender };
}

export interface InboxMessage {
  id: ID;
  date: GameDate;
  kind: InboxKind;
  /** i18n keys: the simulation never stores display text. */
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  /** Characters named in the texts. */
  people?: MessagePerson[];
  /** Limited roles this message says were just freed: it offers to apply for them. */
  vacancies?: string[];
  important: boolean;
  read: boolean;
  /** Only for kind 'decision': false until the protagonist answers (resolveDecision command). */
  resolved?: boolean;
  /** Domain object: pending decision id (kind 'decision'), active task id (kind 'task'). */
  refId?: ID;
  /** Money the message's event moved: group treasury and the protagonist's own (euro). */
  money?: { group: number; personal: number };
  /** Kind 'decision', once answered: the choice taken and its label key. */
  resolution?: { choiceId: string; textKey: string; auto: boolean };
}

export type AgendaKind = 'match' | 'deadline';

/**
 * Dated entries relevant to the protagonist. The scheduler reads them:
 * 'match' -> onMatchday hooks + 'matchday' interrupt, 'deadline' -> 'deadline' interrupt.
 * M1: the football system adds the followed club's matches here.
 * M2: tasks with a due date add 'deadline' entries.
 */
export interface AgendaEntry {
  id: ID;
  date: GameDate;
  kind: AgendaKind;
  labelKey: string;
  params: TextParams;
  /** Domain object this entry points to (match id, task id...). */
  refId?: ID;
}

/** Per-save preferences that affect the simulation. UI-only prefs (language, text size) live in the UI. */
export interface GameSettings {
  interrupts: InterruptSettings;
  autosave: AutosaveFrequency;
}

export interface World {
  seed: number;
  rngState: RngState;
  date: GameDate;
  /** Calendar year in which the current season started (2026 = season 2026/27). */
  season: number;
  /** Counter for deterministic ids (see newId). */
  nextId: number;
  /** Oldest first. */
  inbox: InboxMessage[];
  /** Upcoming entries, past ones are pruned daily. */
  agenda: AgendaEntry[];
  settings: GameSettings;
  /** The protagonist's club, chosen at new game (sez. 1: never changes). */
  followedClubId: ID;
  /** Dynamic club state; static club data stays in data.world.clubs (sim/football/defs.ts). */
  clubs: Record<ID, ClubState>;
  /** Key footballers of every club (generated people). */
  footballers: Record<ID, Footballer>;
  /** Current season competitions and the archive of past final tables. */
  football: FootballState;
  /** Every member of every group and the protagonist (sim/members/types.ts). */
  members: Record<ID, Member>;
  protagonistId: ID;
  groups: Record<ID, Group>;
  /** The animal of the group (sim/group/pet.ts). Absent until it turns up. */
  pet?: PetState;
  /** Cards of who left the protagonist's group (absent: none yet). */
  formerMembers?: FormerMember[];
  /** Sparse social graph: pairKey(a, b) -> edge. Only through sim/members/relations.ts. */
  relations: Record<string, RelationEdge>;
  /** Factions of the detailed groups (sim/group/factions.ts), recomputed monthly. */
  factions: Record<ID, Faction>;
  /** One per club, key = club id (sim/curva/types.ts). */
  fanbases: Record<ID, Fanbase>;
  /** Oldest first (sim/media/news.ts). */
  news: NewsItem[];
  /** Pages of the groups, posts, statements, crisis (sim/media). */
  media: MediaState;
  /** Story flags set by events and systems (numeric; 1 = set). */
  flags: Record<string, number>;
  /** Event engine: history, pending decisions, scheduled effects (sim/events). */
  events: EventsState;
  /** Anti-repetition memory of text variants: base key -> last picked variant numbers. */
  textMemory: Record<string, number[]>;
  /** Followed-club match being played live ("Gioca"), null otherwise (sim/football/live.ts). */
  liveMatch: LiveMatchState | null;
  /** Last followed-club match reports (events, tabellino), newest last (sim/football/report.ts). */
  matchReports: MatchReport[];
  /** Match plan of the followed club per match id (sim/support/plan.ts), pruned after the match. */
  matchdayPlans: Record<ID, MatchdayPlan>;
  /** How well the curva knows each chant, 0-100 (sim/support/chants.ts); missing = chant.initialKnowledge. */
  chantKnowledge: Record<ID, number>;
  /** Sparse fanbase relations: pairKey(clubA, clubB) -> rivalry (sim/rivals). Missing = baseline. */
  rivalries: Record<string, Rivalry>;
  /** Motions on our twinnings (sim/rivals/diplomacy.ts). Absent: none yet. */
  diplomacy?: DiplomacyState;
  /** Truces of our fanbase with the rival ones (sim/rivals/truces.ts). Absent: never one. */
  truces?: TrucesState;
  /** National campaigns against modern football (sim/movement). Absent: never one. */
  movement?: MovementState;
  /** «Imprese», his long stories (sim/ventures). Absent until the system first looks at the game. */
  ventures?: VenturesState;
  /** Life of the followed curva and its common decisions (sim/curva). Absent until its first use. */
  curva?: CurvaState;
  /** Stolen pezze, groups that end and are born for them (sim/banners). Absent until the first one. */
  banners?: BannersState;
  /** Our dealings with the followed club (sim/club). Absent until its first use. */
  clubAffairs?: ClubAffairs;
  /** Pending clash decisions and recent clashes (sim/clashes). */
  clashes: ClashesState;
  /** Questore, searches, convocations (sim/law). */
  law: LawState;
  /** Away trips (sim/trips, Sonnet). */
  trips: TripsState;
  /** Measures of the government (sim/politics): not `ideology`, which is what people think. */
  politics: PoliticsState;
  /** Goals of the protagonist and of his group (sim/goals). */
  goals: GoalsState;
}

/** Choices made on the new game screen. Every field has a default (tests). */
export interface NewGameSetup {
  /** Club of the protagonist. Default: first top-tier club of clubs.json. */
  followedClubId?: ID;
  /** Name, gender, age, occupation, residence, ideology, partner (sim/career/setup.ts). */
  protagonist?: ProtagonistSetup;
}

/** Deterministic id: `${prefix}-${n}`. Never use random or time-based ids in the simulation. */
export function newId(world: Pick<World, 'nextId'>, prefix: string): ID {
  const id = `${prefix}-${world.nextId}`;
  world.nextId += 1;
  return id;
}

/** Season (start year) a date belongs to. */
export function seasonOf(date: GameDate, seasonStart: { month: number; day: number }): number {
  const { year, month, day } = parseDate(date);
  const beforeStart = month < seasonStart.month || (month === seasonStart.month && day < seasonStart.day);
  return beforeStart ? year - 1 : year;
}

/** True on the last day of a season (the day before seasonStart). */
export function isSeasonEnd(date: GameDate, seasonStart: { month: number; day: number }): boolean {
  const next = parseDate(addDays(date, 1));
  return next.month === seasonStart.month && next.day === seasonStart.day;
}

export function createWorld(seed: number, data: GameData, setup: NewGameSetup = {}): World {
  const { time } = data.balance;
  const normalized = normalizeSeed(seed);
  const world: World = {
    seed: normalized,
    rngState: Rng.fromSeed(normalized).getState(),
    date: time.startDate,
    season: seasonOf(time.startDate, time.seasonStart),
    nextId: 1,
    inbox: [],
    agenda: [],
    settings: {
      interrupts: { ...time.continue.defaultInterrupts },
      autosave: time.autosave.defaultFrequency,
    },
    followedClubId: '',
    clubs: {},
    footballers: {},
    football: emptyFootballState(0),
    members: {},
    protagonistId: '',
    groups: {},
    relations: {},
    factions: {},
    fanbases: {},
    news: [],
    media: emptyMediaState(),
    flags: {},
    events: emptyEventsState(),
    textMemory: {},
    liveMatch: null,
    matchReports: [],
    matchdayPlans: {},
    chantKnowledge: {},
    rivalries: {},
    clashes: emptyClashesState(),
    law: emptyLawState(time.startDate, data.balance.law.questore.initial),
    trips: emptyTripsState(),
    politics: emptyPoliticsState(),
    goals: emptyGoalsState(),
  };
  generateFootballWorld(world, data, setup.followedClubId);
  generatePeopleWorld(world, data, setup.protagonist);
  seedRivalries(world, data);
  world.media = createMedia(world, data);
  return world;
}
