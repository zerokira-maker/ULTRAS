/**
 * Football system (M1, M4a): plays the matches of the day for every competition
 * with the event engine, checks coaches mid-season and changes season.
 *
 * Hooks:
 *   onDayEnd     the live match still running (world.liveMatch, finished from its
 *                state), then all unplayed matches dated today; the followed club's
 *                match is detailed (report). Emits football:matchPlayed for each.
 *   onWeekEnd    mid-season coach sackings
 *   onSeasonEnd  archive, promotions/relegations, next season
 * Randomness: one ctx.rng.fork() per hook call that needs it.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext, SimSystem } from '@/core/system';
import { pressedCoach } from '@/sim/club/campaign';
import { clubDef } from './defs';
import { evaluateCoaches, type CoachChange } from './coach';
import { processFootballDay } from './day';
import { closeSeason } from './season';
import { registerFootballMessages } from './messages';
import { publishMatchNews } from './matchNews';
import { allMatches } from './state';
import { computeStandings, isTableComplete, standingsSalt } from './standings';

/** Any match dated today, played or not (a live match finished by command still needs the knockout step). */
function hasMatchesToday(ctx: SimContext): boolean {
  if (ctx.world.liveMatch) return true;
  for (const loc of allMatches(ctx.world)) if (loc.match.date === ctx.date) return true;
  return false;
}

/** Inbox + bus for coach changes. Only the followed club gets a message (example for Sonnet). */
function reportCoachChanges(ctx: SimContext, changes: CoachChange[]): void {
  for (const change of changes) {
    ctx.bus.emit('football:coachSacked', {
      clubId: change.clubId,
      oldCoachId: change.oldCoach.id,
      newCoachId: change.newCoach.id,
      oldName: `${change.oldCoach.firstName} ${change.oldCoach.lastName}`,
    });
    if (change.clubId !== ctx.world.followedClubId) continue;
    pushMessage(ctx, {
      kind: 'news',
      titleKey: 'inbox.football.coachSacked.title',
      bodyKey: 'inbox.football.coachSacked.body',
      params: {
        club: clubDef(ctx.data, change.clubId).name,
        oldCoach: `${change.oldCoach.firstName} ${change.oldCoach.lastName}`,
        newCoach: `${change.newCoach.firstName} ${change.newCoach.lastName}`,
      },
      important: true,
    });
  }
}

export const footballSystem: SimSystem = {
  id: 'football',

  init(ctx) {
    registerFootballMessages(ctx);
  },

  onDayEnd(ctx) {
    if (!hasMatchesToday(ctx)) return;
    const outcome = processFootballDay(ctx.world, ctx.data, ctx.date, ctx.rng.fork());
    for (const loc of outcome.played) {
      ctx.bus.emit('football:matchPlayed', {
        matchId: loc.match.id,
        kind: loc.kind,
        competitionId: loc.competitionId,
      });
    }
    publishMatchNews(ctx);
  },

  onWeekEnd(ctx) {
    const { world, data } = ctx;
    const cfg = data.balance.football.coachSacking.midSeason;
    const rule = {
      base: 0,
      perPositionGap: cfg.perPositionGap,
      gapThreshold: cfg.gapThreshold,
      max: cfg.max,
    };
    // The curva contests our coach (sim/club/campaign.ts): a chance on top of the results.
    const pressed = pressedCoach(world, data);
    let rng: ReturnType<typeof ctx.rng.fork> | null = null;
    const changes: CoachChange[] = [];
    for (const table of world.football.leagues.flatMap((l) => l.tables)) {
      if (isTableComplete(table)) continue;
      const standings = computeStandings(
        table,
        data.balance.football,
        standingsSalt(world.seed, world.football.season, table.id),
      );
      if ((standings[0]?.played ?? 0) < cfg.minRoundsPlayed) continue;
      rng ??= ctx.rng.fork();
      changes.push(...evaluateCoaches(world, data, rng, table, standings, rule, pressed));
    }
    reportCoachChanges(ctx, changes);
  },

  onSeasonEnd(ctx) {
    const summary = closeSeason(ctx.world, ctx.data, ctx.rng.fork());
    reportCoachChanges(ctx, summary.coachChanges);
    ctx.bus.emit('football:seasonClosed', { season: summary.archive.season });
  },
};
