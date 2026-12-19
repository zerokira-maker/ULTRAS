/**
 * The World is the whole simulation state: plain JSON-serializable data only
 * (no classes, no functions, no Map/Set), mutated in place by the systems and
 * saved as-is. Keep it that way: the save system clones and hashes it.
 *
 * M0 contains only the engine fields. Later phases add the domain state from
 * CLAUDE.md sez. 27 as top-level fields (leagues, clubs, fanbases, groups,
 * members, protagonistId, rivalries, politics, news...). Every new field needs:
 * a default in createWorld(), and a save migration (src/save/migrations) that
 * adds it to older saves.
 */
import { Rng, normalizeSeed, type RngState } from './rng';
import { addDays, parseDate, type GameDate } from './date';
import type { InterruptSettings } from './interrupts';
import type { AutosaveFrequency } from '@/data/schemas/balance';
import type { GameData } from '@/data/loader';

export type ID = string;

/** Interpolation values for i18n templates ({member}, {club}, {minute}...). */
export type TextParams = Record<string, string | number>;

export type InboxKind = 'info' | 'news' | 'decision';

export interface InboxMessage {
  id: ID;
  date: GameDate;
  kind: InboxKind;
  /** i18n keys: the simulation never stores display text. */
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  important: boolean;
  read: boolean;
  /** Only for kind 'decision': false until the protagonist answers (choices arrive in M2). */
  resolved?: boolean;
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
  /** Group treasury (euro). Moves into Group in M3. */
  treasury: number;
  /** Oldest first. */
  inbox: InboxMessage[];
  /** Upcoming entries, past ones are pruned daily. */
  agenda: AgendaEntry[];
  settings: GameSettings;
}

/** Deterministic id: `${prefix}-${n}`. Never use random or time-based ids in the simulation. */
export function newId(world: World, prefix: string): ID {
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

export function createWorld(seed: number, data: GameData): World {
  const { time, economy } = data.balance;
  const normalized = normalizeSeed(seed);
  return {
    seed: normalized,
    rngState: Rng.fromSeed(normalized).getState(),
    date: time.startDate,
    season: seasonOf(time.startDate, time.seasonStart),
    nextId: 1,
    treasury: economy.startingTreasury,
    inbox: [],
    agenda: [],
    settings: {
      interrupts: { ...time.continue.defaultInterrupts },
      autosave: time.autosave.defaultFrequency,
    },
  };
}
