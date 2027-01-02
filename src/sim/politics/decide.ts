/**
 * How the measures are born and end. Formulas and numbers: src/data/schemas/politicsBalance.ts.
 * Pure lots keyed by (seed, date), no RNG stream.
 *
 *   endMeasures(ctx)     every morning
 *   politicsWeek(ctx)    once a week: what happened around the matches, and what the government does
 *   outlookOf(...)       how close a new measure is, for the screen
 */
import { addDays, diffDays, month, weekday } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { newId, type TextParams, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { CLIMATES, FACT_KINDS, MEASURE_KINDS, type Climate, type MeasureKind } from '@/data/schemas/politicsBalance';
import { clubDef } from '@/sim/football/defs';
import { clamp, lot } from '@/sim/football/math';
import { allMatches } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { pushNews } from '@/sim/media/news';
import { easedMeasure } from '@/sim/movement/relief';
import { getRivalry } from '@/sim/rivals/relations';
import { guestsOut } from './measures';
import { whereParam } from './texts';
import type { Cause, Fact, Measure } from './types';

const NEWS = ['news', 'politics'].join('.');
const MSG = ['inbox', 'politics'].join('.');

type Salt = 'climate' | 'fact' | 'factMatch' | 'factKind' | 'decide' | 'kind' | 'region' | 'weeks';
const draw = (world: World, key: Salt, on: string | number = world.date): number => lot(world.seed, on, lotKey('politics', key));

function weighted<T>(items: readonly T[], weight: (item: T) => number, u: number): T | null {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  if (total <= 0) return null;
  let left = u * total;
  return items.find((item) => (left -= weight(item)) < 0) ?? null;
}

export function climateOf(world: World, data: GameData): Climate {
  return weighted(CLIMATES, (c) => data.balance.politics.climate[c].weight, draw(world, 'climate', world.season)) ?? 'normal';
}

/* --------------------------------------------------------------- facts */

function remember(world: World, data: GameData, fact: Fact, tension: number): void {
  const state = world.politics;
  state.facts = [...state.facts, fact].slice(-data.balance.politics.keep.facts);
  state.tension = clamp(state.tension + tension, 0, 100);
}

/** One of the matches of the others went wrong. */
function factElsewhere(ctx: SimContext, since: string): void {
  const { world, data } = ctx;
  const cfg = data.balance.politics;
  if (draw(world, 'fact') >= cfg.facts.chance * cfg.climate[climateOf(world, data)].facts) return;
  const played = [...allMatches(world)]
    .map((l) => l.match)
    .filter((m) => m.result && m.date >= since && m.date < world.date && m.home !== world.followedClubId && m.away !== world.followedClubId);
  const kind = weighted(FACT_KINDS, (k) => cfg.facts.kinds[k].weight, draw(world, 'factKind'));
  // Trouble between the sectors needs somebody in the away one; people also meet far from the stadium.
  const possible = kind === 'stadium' ? played.filter((m) => !guestsOut(world, data, m)) : played;
  const match = weighted(possible, (m) => cfg.facts.pairs[getRivalry(world, data, m.home, m.away).type], draw(world, 'factMatch'));
  if (!match || !kind) return;
  remember(world, data, { kind, date: match.date, home: match.home, away: match.away }, cfg.facts.kinds[kind].tension);
  pushNews(ctx, {
    key: `${NEWS}.fact.${kind}`,
    params: { home: clubDef(data, match.home).name, away: clubDef(data, match.away).name },
    scope: 'national',
  });
}

/** The match against them nearest to that day: people also look for each other before it. */
function matchOfClash(world: World, them: string, date: string): Match | null {
  const us = world.followedClubId;
  const away = (m: Match): number => Math.abs(diffDays(m.date, date));
  return [...allMatches(world)]
    .map((l) => l.match)
    .filter((m) => (m.home === us && m.away === them) || (m.home === them && m.away === us))
    .reduce<Match | null>((best, m) => (!best || away(m) < away(best) ? m : best), null);
}

/** Clashes stopped by the police and closed sectors of ours: they are already in the news. */
function ourFacts({ world, data }: SimContext, since: string): void {
  const { ours } = data.balance.politics;
  const us = world.followedClubId;
  const recent = (date: string): boolean => date >= since && date < world.date;
  for (const c of world.clashes.history) {
    if (!recent(c.date) || (c.resolution !== 'police' && c.arrested === 0)) continue;
    const match = matchOfClash(world, c.context.opponentClubId, c.date);
    if (match) remember(world, data, { kind: 'ours', date: c.date, home: match.home, away: match.away }, ours.clash);
  }
  for (const s of world.clubs[us]?.sanctions ?? []) {
    if (!recent(s.date) || s.kind !== 'sectorClosure') continue;
    const match = [...allMatches(world)].find((l) => l.match.date === s.date && (l.match.home === us || l.match.away === us))?.match;
    if (match) remember(world, data, { kind: 'ours', date: s.date, home: match.home, away: match.away }, ours.closure);
  }
}

/* ------------------------------------------------------------ measures */

/** Can a new measure be taken today, whatever the chance. */
function canDecide(world: World, data: GameData): boolean {
  const { limits, week } = data.balance.politics;
  const { measures, past } = world.politics;
  const all = [...past, ...measures];
  const last = all.at(-1);
  return (
    week.months.includes(month(world.date)) &&
    measures.length < limits.together &&
    all.filter((m) => m.season === world.season).length < limits.perSeason &&
    (!last || diffDays(last.decidedOn, world.date) >= limits.gapDays)
  );
}

export function weeklyChance(world: World, data: GameData): number {
  if (!canDecide(world, data)) return 0;
  const { chance, climate } = data.balance.politics;
  return Math.min(chance.max, climate[climateOf(world, data)].base + Math.max(0, world.politics.tension - chance.tensionFrom) * chance.perPoint);
}

export function outlookOf(world: World, data: GameData): 'low' | 'medium' | 'high' {
  const { outlook } = data.balance.politics;
  const p = weeklyChance(world, data);
  return p >= outlook.high ? 'high' : p >= outlook.medium ? 'medium' : 'low';
}

/** Where the last serious fact happened, if our club plays there this season: the others can have a measure of their own, nobody would tell us. */
function regionNearUs(world: World, data: GameData, cause: Cause): string | null {
  if (cause.kind === 'climate') return null;
  const { region } = clubDef(data, cause.home);
  const us = world.clubs[world.followedClubId];
  const near = Object.values(world.clubs).some((c) => c.leagueId === us?.leagueId && c.poolId === us?.poolId && clubDef(data, c.id).region === region);
  return near ? region : null;
}

function kindFor(world: World, data: GameData, cause: Cause, region: string | null): MeasureKind | null {
  const { kinds, limits } = data.balance.politics;
  const all = [...world.politics.past, ...world.politics.measures].filter((m) => m.season === world.season);
  const bans = (k: MeasureKind): boolean => kinds[k].effects.bans.length > 0;
  const bansFull = all.filter((m) => bans(m.kind)).length >= limits.bansPerSeason;
  const weight = (k: MeasureKind): number => {
    if (all.some((m) => m.kind === k) || world.politics.measures.some((m) => m.kind === k)) return 0;
    if (bans(k) && (bansFull || world.politics.measures.some((m) => bans(m.kind)))) return 0;
    if (kinds[k].regional === 'always' && region === null) return 0;
    return kinds[k].weight[cause.kind] * easedMeasure(world, data, k);
  };
  return weighted(MEASURE_KINDS, weight, draw(world, 'kind'));
}

function decide(ctx: SimContext): void {
  const { world, data } = ctx;
  const { week, kinds, chance } = data.balance.politics;
  if (draw(world, 'decide') >= weeklyChance(world, data)) return;
  const state = world.politics;
  const cause: Cause = state.facts.findLast((f) => diffDays(f.date, world.date) <= week.causeDays) ?? { kind: 'climate' };
  const near = regionNearUs(world, data, cause);
  const kind = kindFor(world, data, cause, near);
  if (!kind) return;
  const { regional, weeks } = kinds[kind];
  const local = regional === 'always' || draw(world, 'region') < regional;
  const length = weeks.min + Math.floor(draw(world, 'weeks') * (weeks.max - weeks.min + 1));
  const from = addDays(world.date, week.noticeDays);
  const measure: Measure = {
    id: newId(world, 'measure'),
    kind,
    region: local ? near : null,
    season: world.season,
    decidedOn: world.date,
    from,
    until: addDays(from, length * 7 - 1),
    cause: cause.kind === 'climate' ? cause : { ...cause },
  };
  state.measures.push(measure);
  state.tension = Math.round(state.tension * chance.after);
  announce(ctx, measure);
}

/** Names and dates of a measure, for messages and news. */
function paramsOf(data: GameData, m: Measure): TextParams {
  return {
    measure: `$t(politics.kind.${m.kind}.name)`,
    what: `$t(politics.kind.${m.kind}.what)`,
    where: whereParam(m),
    from: m.from,
    until: m.until,
    ...(m.cause.kind !== 'climate' && { home: clubDef(data, m.cause.home).name, away: clubDef(data, m.cause.away).name }),
  };
}

function announce(ctx: SimContext, m: Measure): void {
  const params = paramsOf(ctx.data, m);
  pushMessage(ctx, {
    kind: 'info',
    titleKey: `${MSG}.announced.title`,
    bodyKey: `${MSG}.announced.body.${m.cause.kind}`,
    params,
    important: true,
  });
  pushNews(ctx, { key: `${NEWS}.start.${m.kind}`, params, scope: 'national', important: true });
}

export function endMeasures(ctx: SimContext): void {
  const { world, data } = ctx;
  const state = world.politics;
  const over = state.measures.filter((m) => m.until < world.date);
  if (over.length === 0) return;
  state.measures = state.measures.filter((m) => m.until >= world.date);
  state.past = [...state.past, ...over].slice(-data.balance.politics.keep.past);
  for (const m of over) {
    const params = paramsOf(data, m);
    pushMessage(ctx, { kind: 'info', titleKey: `${MSG}.ended.title`, bodyKey: `${MSG}.ended.body`, params });
    pushNews(ctx, { key: `${NEWS}.end`, params, scope: 'national' });
  }
}

export function politicsWeek(ctx: SimContext): void {
  const { world, data } = ctx;
  const { week } = data.balance.politics;
  if (weekday(world.date) !== week.day) return;
  const since = addDays(world.date, -7);
  world.politics.tension = Math.max(0, world.politics.tension - week.decay);
  factElsewhere(ctx, since);
  ourFacts(ctx, since);
  decide(ctx);
}
