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
import { blockingMessageId } from './pending';
import type { AgendaEntry, GameSettings, InboxMessage, MessagePerson, World } from './world';
import type { GameData } from '@/data/loader';
import { clubRef, type ClubRef } from '@/sim/football/views';
import { memberLevel } from '@/sim/career/roles';
import { goesToday } from '@/sim/career/attendance';
import { matchToPlay } from '@/sim/career/views';
import { ventureBrief, type VentureBrief } from '@/sim/ventures/views';
import type { Gender } from '@/data/schemas/people';
import { getProtagonist } from '@/sim/members/people';
import { formerRecord } from '@/sim/group/former';
import { protagonistTreasury } from '@/sim/group/queries';
import { todaysWeatherView, type WeatherView } from '@/sim/weather/views';

const AGENDA_PREVIEW = 10;

export interface Snapshot {
  seed: number;
  date: GameDate;
  weekday: Weekday;
  season: number;
  /** Our city today. */
  weather: WeatherView;
  /** Treasury of the protagonist's (affiliated) group, Group.treasury. */
  treasury: number;
  /** Newest first. */
  inbox: InboxMessage[];
  unreadCount: number;
  /** Inbox message of the choice Continue is waiting for, null when free to go on. */
  blockedBy: string | null;
  /** Next agenda entries from today, soonest first. */
  agenda: AgendaEntry[];
  flags: {
    isMatchday: boolean;
    /** Today's match is still to be played, or being played: Continue is off. */
    matchToPlay: boolean;
    /** He is not at the stadium for it: he can only watch it on television. */
    matchOnTv: boolean;
    hasPendingDecision: boolean;
    hasImportantUnread: boolean;
  };
  settings: GameSettings;
  /** Match being played live (world.liveMatch); details: worker getMatchCentre(). */
  liveMatchId: string | null;
  /** «Imprese»: the story under way, null without one. */
  venture: VentureBrief | null;
  /** The protagonist's club (UI accent color = colors[0], sez. 26). */
  followedClub: ClubRef;
  /** Top bar summary. Full profile: worker getProtagonist(). */
  protagonist: {
    id: string;
    name: string;
    gender: Gender;
    age: number;
    /** Primary role id (i18n role.<id>.name). */
    roleId: string | null;
    level: number;
    personalMoney: number;
    respect: number;
    activeTasks: number;
  };
}

export function buildSnapshot(world: World, data: GameData): Snapshot {
  const inbox = world.inbox
    .slice()
    .reverse()
    .map((m) => ({
      ...m,
      params: { ...m.params },
      // Who left the group opens their frozen card; without one, a purged member has nothing to open.
      ...(m.people
        ? {
            people: m.people.flatMap<MessagePerson>((x) => {
              const member = world.members[x.id];
              const former = formerRecord(world, x.id);
              if (former && member?.groupId !== former.groupId) return [{ ...x, former: true, ...(member ? { look: { age: member.age, gender: member.gender } } : {}) }];
              return member ? [{ ...x, groupId: member.groupId, look: { age: member.age, gender: member.gender } }] : [];
            }),
          }
        : {}),
      ...(m.vacancies ? { vacancies: [...m.vacancies] } : {}),
    }));
  return {
    seed: world.seed,
    date: world.date,
    weekday: weekday(world.date),
    season: world.season,
    weather: todaysWeatherView(world, data),
    treasury: protagonistTreasury(world),
    inbox,
    unreadCount: inbox.filter((m) => !m.read).length,
    blockedBy: blockingMessageId(world),
    agenda: world.agenda.slice(0, AGENDA_PREVIEW).map((e) => ({ ...e, params: { ...e.params } })),
    flags: {
      isMatchday: isMatchday(world),
      matchToPlay: matchToPlay(world),
      matchOnTv: matchToPlay(world) && !goesToday(world, data),
      hasPendingDecision: world.inbox.some(isPendingDecision),
      hasImportantUnread: world.inbox.some((m) => m.important && !m.read),
    },
    settings: {
      interrupts: { ...world.settings.interrupts },
      autosave: world.settings.autosave,
    },
    liveMatchId: world.liveMatch?.matchId ?? null,
    venture: ventureBrief(world),
    followedClub: clubRef(data, world.followedClubId),
    protagonist: protagonistSummary(world, data),
  };
}

function protagonistSummary(world: World, data: GameData): Snapshot['protagonist'] {
  const p = getProtagonist(world);
  return {
    id: p.id,
    name: `${p.firstName} ${p.lastName}`,
    gender: p.gender,
      age: p.age,
    roleId: p.roles[0] ?? null,
    level: memberLevel(data, p),
    personalMoney: p.personalMoney,
    respect: Math.round(p.status.respect),
    activeTasks: p.career.tasks.length,
  };
}
