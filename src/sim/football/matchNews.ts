/**
 * Result news of the followed club (sez. 23): one news item per match played, chosen
 * among the `news.match.*` models (each with .title and .body variant groups).
 *
 * Choice (first rule that applies; "own" = followed club, outcome from the 90'/120' score):
 *   1 derby         same city as the opponent (hook for strong rivalries once rivalry data
 *                   exists, M5/M7) -> derbyWin / derbyLoss / derbyDraw
 *   2 cup           cup match: won the final -> cupWin; went through -> cupThrough; out -> cupLoss
 *   3 last minute   own decisive goal at/after news.lastMinute that turns a draw into a win
 *                   (lastMinuteWin) or a defeat into a draw (lastMinuteDraw)
 *   4 comeback      won after trailing at some point
 *   5 collapse      lost after leading by news.collapseLead or more
 *   6 red card      own red card (or second yellow) in a win / defeat -> redCardWin / redCardLoss
 *   7 big margin    win / defeat by news.bigMargin goals or more -> bigWin / bigLoss
 *   8 goalless      0-0
 *   9 support       not lost, own IT >= supportHigh and ahead of the rival's by supportGap -> supportCarried;
 *                   not won, own IT <= supportLow -> supportFlat;
 *                   never with our sector closed
 *  10 plain         win / loss / draw
 * Params: {club} {opponent} {score} (own-rival) {homeScore} {awayScore} {scorer} {minute} {redMinute} (first red card of the followed club, only when present) {competition}.
 */
import type { World } from '@/core/world';
import type { SimContext } from '@/core/system';
import { pushNews } from '@/sim/media/news';
import type { GameData } from '@/data/loader';
import type { ChronicleBalance } from '@/data/schemas/chronicleBalance';
import { hasTextKey } from '@/data/textCatalog';
import { ANONYMOUS_KEY, minuteLabel } from './chronicle';
import { clubDef } from './defs';
import type { LiveEvent, MatchReport } from './liveTypes';
import { competitionRef } from './queries';
import { findMatch } from './state';

export const MATCH_NEWS_IDS = [
  'win',
  'loss',
  'draw',
  'bigWin',
  'bigLoss',
  'comeback',
  'lastMinuteWin',
  'lastMinuteDraw',
  'collapse',
  'derbyWin',
  'derbyLoss',
  'derbyDraw',
  'cupWin',
  'cupLoss',
  'cupThrough',
  'goalless',
  'supportCarried',
  'supportFlat',
  'redCardWin',
  'redCardLoss',
] as const;
export type MatchNewsId = (typeof MATCH_NEWS_IDS)[number];

/** Built from parts: a namespace prefix, not a leaf key (the i18n source scan reads literals). */
export const MATCH_NEWS_NS = ['news', 'match'].join('.');

/** What the choice rules look at, from the followed club's point of view. */
export interface MatchFacts {
  ownGoals: number;
  rivalGoals: number;
  isCup: boolean;
  isCupFinal: boolean;
  /** Knockout: the followed club goes through (also after extra time / penalties). */
  advanced: boolean;
  derby: boolean;
  /** Largest own lead / deficit reached during the match. */
  maxLead: number;
  maxDeficit: number;
  /** Own goal at minute >= news.lastMinute that changed the outcome class (draw->win, loss->draw). */
  lateTurn: 'win' | 'draw' | null;
  ownRed: boolean;
  supportOwn: number;
  supportRival: number;
  /** Our sector was closed, or we could not travel: the result says nothing about the support. */
  curvaOut?: boolean;
}

export function chooseMatchNews(f: MatchFacts, cfg: ChronicleBalance['news']): MatchNewsId {
  const diff = f.ownGoals - f.rivalGoals;
  const outcome = diff > 0 ? 'win' : diff < 0 ? 'loss' : 'draw';
  if (f.derby) return outcome === 'win' ? 'derbyWin' : outcome === 'loss' ? 'derbyLoss' : 'derbyDraw';
  if (f.isCup) return f.advanced ? (f.isCupFinal ? 'cupWin' : 'cupThrough') : 'cupLoss';
  if (f.lateTurn === 'win') return 'lastMinuteWin';
  if (f.lateTurn === 'draw') return 'lastMinuteDraw';
  if (outcome === 'win' && f.maxDeficit >= 1) return 'comeback';
  if (outcome === 'loss' && f.maxLead >= cfg.collapseLead) return 'collapse';
  if (f.ownRed && outcome === 'win') return 'redCardWin';
  if (f.ownRed && outcome === 'loss') return 'redCardLoss';
  if (outcome === 'win' && diff >= cfg.bigMargin) return 'bigWin';
  if (outcome === 'loss' && -diff >= cfg.bigMargin) return 'bigLoss';
  if (f.ownGoals === 0 && f.rivalGoals === 0) return 'goalless';
  if (f.curvaOut) return outcome;
  if (outcome !== 'loss' && f.supportOwn >= cfg.supportHigh && f.supportOwn - f.supportRival >= cfg.supportGap)
    return 'supportCarried';
  if (outcome !== 'win' && f.supportOwn <= cfg.supportLow) return 'supportFlat';
  return outcome;
}

/** Derby: same city (strong-rivalry data does not exist yet). */
export function isDerby(data: GameData, clubA: string, clubB: string): boolean {
  return clubDef(data, clubA).city === clubDef(data, clubB).city;
}

export interface MatchNewsDraft {
  id: MatchNewsId;
  params: Record<string, string | number>;
}

/** Facts and params of a finished followed-club match (report) -> the news to publish. */
export function matchNewsFor(
  world: World,
  data: GameData,
  report: MatchReport,
  roundKey: number | string,
): MatchNewsDraft {
  const cfg = data.balance.chronicle.news;
  const followedSide = report.homeId === world.followedClubId ? 'home' : 'away';
  const own = followedSide;
  const opponentId = followedSide === 'home' ? report.awayId : report.homeId;
  const ownGoals = report.result[own];
  const rivalGoals = report.result[own === 'home' ? 'away' : 'home'];
  const isCup = report.kind === 'cup';

  let maxLead = 0;
  let maxDeficit = 0;
  let ownRed = false;
  let redMinute: string | null = null;
  let lateTurn: MatchFacts['lateTurn'] = null;
  let lastGoal: Extract<LiveEvent, { kind: 'goal' }> | null = null;
  let decisive: { scorerId: string | null; minute: string } | null = null;
  const outcome = ownGoals > rivalGoals ? 'win' : ownGoals < rivalGoals ? 'loss' : 'draw';
  for (const e of report.events) {
    const diff = followedSide === 'home' ? e.score[0] - e.score[1] : e.score[1] - e.score[0];
    maxLead = Math.max(maxLead, diff);
    maxDeficit = Math.max(maxDeficit, -diff);
    if (e.kind === 'card' && e.side === followedSide && e.color !== 'yellow' && !ownRed) {
      ownRed = true;
      redMinute = minuteLabel(e);
    }
    if (e.kind === 'goal') {
      const mine = e.side === followedSide;
      lastGoal = e;
      // Decisive goal: last goal of the winner (or of anyone in a draw, preferring the followed club).
      if ((outcome === 'win' && mine) || (outcome === 'loss' && !mine) || outcome === 'draw')
        decisive = { scorerId: e.scorerId, minute: minuteLabel(e) };
    }
  }
  // Late turn: the last goal of the match is the followed club's, late, and flipped the outcome class.
  const last = lastGoal as Extract<LiveEvent, { kind: 'goal' }> | null;
  if (last && last.side === followedSide) {
    const prev = followedSide === 'home' ? last.score[0] - 1 - last.score[1] : last.score[1] - 1 - last.score[0];
    // before the goal: level -> now ahead (win), or one behind -> now level (draw)
    if (last.minute < cfg.lastMinute) lateTurn = null;
    else if (outcome === 'win' && prev === 0) lateTurn = 'win';
    else if (outcome === 'draw' && prev === -1) lateTurn = 'draw';
    else lateTurn = null;
  }

  const advanced = isCup
    ? outcome === 'win' || (outcome === 'draw' && (report.result.winnerId ?? '') === world.followedClubId)
    : false;
  const facts: MatchFacts = {
    ownGoals,
    rivalGoals,
    isCup,
    isCupFinal: isCup && roundKey === 'final',
    advanced,
    derby: isDerby(data, world.followedClubId, opponentId),
    maxLead,
    maxDeficit,
    lateTurn,
    ownRed,
    supportOwn: report.support[own],
    supportRival: report.support[own === 'home' ? 'away' : 'home'],
    curvaOut: report.curvaOut !== undefined || (followedSide === 'away' && report.guestsOut === true),
  };
  const id = chooseMatchNews(facts, cfg);
  const scorerName = decisive?.scorerId
    ? (() => {
        const f = world.footballers[decisive.scorerId];
        return f ? `${f.firstName} ${f.lastName}` : `$t(${ANONYMOUS_KEY})`;
      })()
    : `$t(${ANONYMOUS_KEY})`;
  return {
    id,
    params: {
      club: clubDef(data, world.followedClubId).name,
      opponent: clubDef(data, opponentId).name,
      score: `${ownGoals}-${rivalGoals}`,
      homeScore: report.result.home,
      awayScore: report.result.away,
      scorer: scorerName,
      minute: decisive?.minute ?? '90',
      ...(redMinute !== null ? { redMinute } : {}),
      competition: competitionRef(data, report).name,
    },
  };
}

/**
 * Publishes the result news of the followed club's matches not yet published (today's, or late ones; called by the
 * football system at the end of the day, so a live ("Gioca") and a simulated match leave
 * the same world: same RNG order, same ids).
 */
export function publishMatchNews(ctx: SimContext): void {
  const { world, data } = ctx;
  for (const report of world.matchReports) {
    if (report.newsPublished || report.date > ctx.date) continue;
    report.newsPublished = true;
    const loc = findMatch(world, report.matchId);
    if (!loc) continue;
    const draft = matchNewsFor(world, data, report, loc.round);
    const base = `${MATCH_NEWS_NS}.${draft.id}`;
    // Texts are authored separately: no model in the catalog, no news (never a raw key).
    if (!hasTextKey(data.text, `${base}.title`) || !hasTextKey(data.text, `${base}.body`)) continue;
    pushNews(ctx, {
      key: base,
      params: draft.params,
      scope: draft.id === 'cupWin' ? 'national' : 'local',
      important: draft.id === 'cupWin' || draft.id.startsWith('derby'),
    });
  }
}
