/**
 * Contract between the engine and the simulation systems (src/sim/*).
 *
 * A system is a stateless object with optional hooks. All state lives in the
 * World; hooks mutate it in place through ctx.world. Hooks run in the order of
 * SYSTEM_ORDER (src/core/systemOrder.ts), never call each other directly, and
 * communicate through world state or the event bus.
 */
import type { EventBus } from './eventBus';
import type { GameDate } from './date';
import type { InterruptReason } from './interrupts';
import type { Rng } from './rng';
import type { InboxMessage, World } from './world';
import type { GameData } from '@/data/loader';
import type { LifeEventKind } from '@/data/schemas/people';
import type { LeaveReason } from '@/sim/group/membership';
import type { ClashResolution } from '@/data/schemas/clashesBalance';
import type { TrialCharge, TrialOutcome } from '@/data/schemas/justiceBalance';

/** Events emitted on ctx.bus. Add new events here with their payload type. */
export interface SimEvents {
  'day:start': { date: GameDate };
  'day:end': { date: GameDate };
  'month:end': { date: GameDate };
  'season:end': { season: number };
  'inbox:added': { message: InboxMessage };
  /** A match of any competition was played (sim/football). */
  'football:matchPlayed': { matchId: string; kind: 'league' | 'cup' | 'playoff'; competitionId: string };
  'football:coachSacked': { clubId: string; oldCoachId: string; newCoachId: string; oldName: string };
  /** Fired after the archive of `season` and the setup of the next one. */
  'football:seasonClosed': { season: number };
  /** A decision event was answered (auto = expired, default choice). */
  'events:decisionResolved': { eventId: string; choiceId: string; auto: boolean };
  /** The protagonist got a role (candidacy, event, level 0 ladder). */
  'career:roleGranted': { roleId: string; source: 'candidacy' | 'event' | 'ladder' };
  /** A task reached its due date (or was declined). */
  'career:taskClosed': { taskId: string; outcome: 'success' | 'failure' | 'ignored' | 'declined' };
  /* M3: members, group, curva. Listeners (inbox, news) are Sonnet's: subscribe in a system's init(). */
  /** A member (NPC or protagonist) lost a role: demotion, lost election (sim/career/appointments.ts). */
  'career:roleLost': { memberId: string; roleId: string };
  /** NPC life event (sim/members/life.ts). */
  'members:lifeEvent': { memberId: string; kind: LifeEventKind };
  'members:retired': { memberId: string; historic: boolean };
  /** A member left a group (reason: sim/group/membership.ts LEAVE_REASONS). */
  'members:left': {
    memberId: string;
    groupId: string;
    reason: LeaveReason;
    /** Held when they left (already dropped by now). */
    roles: string[];
  };
  'group:roleFilled': { groupId: string; roleId: string; memberId: string };
  /** motion: by a vote of no confidence, that has its own messages (sim/career/motion.ts). */
  'group:leaderChanged': { groupId: string; from: string; to: string; motion?: true };
  'group:assembly': { groupId: string };
  'group:recruitment': { groupId: string; candidates: number; joined: number; detailed: number };
  'group:split': { fromGroupId: string; toGroupId: string; factionId: string | null };
  'group:founded': { groupId: string; founderId: string; splitFrom: string | null };
  /** mergedInto: the group did not just end, it joined that one (sim/curva/lifecycle.ts). quiet: its end has its own messages (sim/banners). */
  'group:dissolved': { groupId: string; mergedInto?: string; quiet?: true };
  'curva:hegemonyChanged': { clubId: string; from: string | null; to: string | null };
  /* M5: clashes and law. */
  /** A clash ended (after the loot choice, if any): sim/clashes/consequences.ts finalizeClash. */
  'clash:resolved': { clashId: string; resolution: ClashResolution; opponentClubId: string };
  /** A member was stopped or arrested (sim/law/justice.ts). */
  'law:case': { memberId: string; kind: 'stop' | 'arrest' };
  'law:daspo': { memberId: string; months: number; reporting: boolean };
  /** Stored or carried material searched (units = illegal units confiscated). */
  'law:search': { groupId: string; units: number };
  /* M7: justice. The informer is never shown to the player. */
  'law:trialOpened': { trialId: string; memberId: string; charge: TrialCharge };
  'law:verdict': { memberId: string; outcome: TrialOutcome; charge: TrialCharge };
  /** Search at the protagonist's home (units = 0: nothing found or nothing there). */
  'law:homeSearch': { groupId: string | null; units: number };
  'law:informerStart': { memberId: string };
  'law:informerFound': { memberId: string; by: 'protagonist' | 'npc' };
}

/** Long-lived context shared by all systems of one engine instance. */
export interface SimContext {
  readonly world: World;
  readonly data: GameData;
  /** Main simulation RNG. Fork it (ctx.rng.fork()) for long isolated consumers. */
  readonly rng: Rng;
  readonly bus: EventBus<SimEvents>;
  /** Shortcut for world.date (the day being processed). */
  readonly date: GameDate;
  /** Asks Continue to stop. Whether it stops depends on world.settings.interrupts. */
  interrupt(reason: InterruptReason, refId?: string): void;
}

/**
 * Hook timing for a day D (see scheduler.ts):
 *   onDayStart(D)            when the game arrives on D (the protagonist sees D)
 *   -- Continue pressed --
 *   onMatchday(D)            if the followed club plays on D (agenda 'match')
 *   onDayEnd(D)
 *   onWeekEnd(D)             if D is the last day of the week (balance time.weekEndsOn)
 *   onMonthEnd(D)            if D is the last day of the month
 *   onSeasonEnd(D)           if D is the last day of the season
 *   then the date moves to D+1 and onDayStart(D+1) runs.
 */
export interface SimSystem {
  readonly id: string;
  /** Called once per engine instance (new game or load). Subscribe to bus events here. */
  init?(ctx: SimContext): void;
  onDayStart?(ctx: SimContext): void;
  onMatchday?(ctx: SimContext): void;
  onDayEnd?(ctx: SimContext): void;
  onWeekEnd?(ctx: SimContext): void;
  onMonthEnd?(ctx: SimContext): void;
  onSeasonEnd?(ctx: SimContext): void;
}

export type SystemHook = Exclude<keyof SimSystem, 'id' | 'init'>;
