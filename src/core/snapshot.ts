/**
 * Snapshot: the light, read-only view of the World sent to the UI after every
 * engine call. It must stay small (no full world) and structured-clonable.
 *
 * Screens that need more data (member lists, tables...) should get dedicated
 * query methods on the worker API returning their own view models, not a
 * bigger snapshot. Add here only what the shell shows on every screen.
 */
import { isMatchday } from './agenda';
import { weekday, type GameDate, type Weekday } from './date';
import { isPendingDecision } from './inbox';
import type { AgendaEntry, GameSettings, InboxMessage, World } from './world';
import type { GameData } from '@/data/loader';
import { clubRef, type ClubRef } from '@/sim/football/views';

const AGENDA_PREVIEW = 10;

export interface Snapshot {
  seed: number;
  date: GameDate;
  weekday: Weekday;
  season: number;
  treasury: number;
  /** Newest first. */
  inbox: InboxMessage[];
  unreadCount: number;
  /** Next agenda entries from today, soonest first. */
  agenda: AgendaEntry[];
  flags: {
    isMatchday: boolean;
    hasPendingDecision: boolean;
    hasImportantUnread: boolean;
  };
  settings: GameSettings;
  /** The protagonist's club (UI accent color = colors[0], sez. 26). */
  followedClub: ClubRef;
}

export function buildSnapshot(world: World, data: GameData): Snapshot {
  const inbox = world.inbox
    .slice()
    .reverse()
    .map((m) => ({ ...m, params: { ...m.params } }));
  return {
    seed: world.seed,
    date: world.date,
    weekday: weekday(world.date),
    season: world.season,
    treasury: world.treasury,
    inbox,
    unreadCount: inbox.filter((m) => !m.read).length,
    agenda: world.agenda.slice(0, AGENDA_PREVIEW).map((e) => ({ ...e, params: { ...e.params } })),
    flags: {
      isMatchday: isMatchday(world),
      hasPendingDecision: world.inbox.some(isPendingDecision),
      hasImportantUnread: world.inbox.some((m) => m.important && !m.read),
    },
    settings: {
      interrupts: { ...world.settings.interrupts },
      autosave: world.settings.autosave,
    },
    followedClub: clubRef(data, world.followedClubId),
  };
}
