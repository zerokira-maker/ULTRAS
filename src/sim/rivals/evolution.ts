/**
 * Relations between fanbases that change without us (sez. 14, pillar 4). Rules and formulas in
 * src/data/schemas/rivalsBalance.ts (`evolution`). Runs at the end of the month (system.ts).
 *
 *   turnsOfMonth(data, seed, season, month)   changes of type that fall in a month
 *   evolveRivalries(world, data)              turns, then minor episodes of the other pairs
 *
 * Never touches the pairs of the followed fanbase: those change only for what happens to us.
 * Stateless: everything is a lot() of seed, season, date and pair, the engine RNG is not used and
 * candidates are sorted by key. A turn without candidates is lost (it does not move to later months).
 */
import { isSameMonth, month } from '@/core/date';
import { lotKey } from '@/core/lots';
import { seasonOf, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { hasClub } from '@/sim/football/defs';
import { clamp, lot, round1 } from '@/sim/football/math';
import { allTables } from '@/sim/football/state';
import { pairIds, pairKey } from '@/sim/members/relations';
import { getRivalry, recordEpisode, rivalryType, thresholdBetween, VALUE_STEP } from './relations';
import { RIVALRY_TYPES, type RivalryType } from './types';

interface Candidate {
  key: string;
  value: number;
  type: RivalryType;
}

/** Ids (0, 1, ...) of the season's turns that fall in this month. */
export function turnsOfMonth(data: GameData, seed: number, season: number, monthNumber: number): number[] {
  const { changesPerSeason: n, months } = data.balance.rivals.evolution;
  const count = n.min + Math.floor(lot(seed, season, lotKey('rivals', 'turnCount')) * (n.max - n.min + 1));
  return Array.from({ length: count }, (_, i) => i).filter(
    (i) => months[Math.floor(lot(seed, season, lotKey('rivals', 'turnMonth'), i) * months.length)] === monthNumber,
  );
}

/** Neither side is ours (and both clubs exist in the data). */
function evolves(world: World, data: GameData, a: string, b: string): boolean {
  return a !== world.followedClubId && b !== world.followedClubId && hasClub(data, a) && hasClub(data, b);
}

/** Pairs that played a league match in the month of world.date, sorted. */
function pairsMet(world: World, data: GameData): string[] {
  const keys = new Set<string>();
  for (const table of allTables(world))
    for (const round of table.rounds)
      for (const m of round.matches)
        if (m.result && isSameMonth(m.date, world.date) && evolves(world, data, m.home, m.away))
          keys.add(pairKey(m.home, m.away));
  return [...keys].sort();
}

function isResting(world: World, data: GameData, key: string): boolean {
  const { restSeasons } = data.balance.rivals.evolution;
  const { seasonStart } = data.balance.time;
  return (world.rivalries[key]?.history ?? []).some(
    (h) => h.change && world.season - seasonOf(h.date, seasonStart) <= restSeasons,
  );
}

/** Pairs that may change type this month: the ones that met, plus every friendship. */
function turnCandidates(world: World, data: GameData, met: string[]): Candidate[] {
  const friends = Object.values(world.rivalries)
    .filter((r) => (r.type === 'friendly' || r.type === 'twinned') && evolves(world, data, r.a, r.b))
    .map((r) => pairKey(r.a, r.b));
  return [...new Set([...met, ...friends])]
    .sort()
    .filter((key) => !isResting(world, data, key))
    .map((key) => {
      const { value, type } = getRivalry(world, data, ...pairIds(key));
      return { key, value, type };
    });
}

/** Weighted pick with a draw in [0, 1). */
function pickWeighted<T>(items: T[], weight: (item: T) => number, draw: number): T | undefined {
  let left = draw * items.reduce((sum, item) => sum + weight(item), 0);
  return items.find((item) => (left -= weight(item)) < 0) ?? items.at(-1);
}

/** One change of type. Returns the key of the pair, null when nobody can change. */
function makeTurn(world: World, data: GameData, met: string[], turn: number): string | null {
  const cfg = data.balance.rivals.evolution;
  const candidates = turnCandidates(world, data, met);
  const step = pickWeighted(
    cfg.turns.filter((t) => t.weight > 0 && candidates.some((c) => c.type === t.from)),
    (t) => t.weight,
    lot(world.seed, world.date, lotKey('rivals', 'turnStep'), turn),
  );
  if (!step) return null;
  const threshold = thresholdBetween(data, step.from, step.to);
  const pair = pickWeighted(
    candidates.filter((c) => c.type === step.from),
    (c) => Math.exp(-Math.abs(c.value - threshold) / cfg.spread),
    lot(world.seed, world.date, lotKey('rivals', 'turnPair'), turn),
  );
  if (!pair) return null;
  const better = RIVALRY_TYPES.indexOf(step.to) < RIVALRY_TYPES.indexOf(step.from);
  const value = threshold + (better ? cfg.turnMargin : -cfg.turnMargin);
  recordEpisode(world, data, ...pairIds(pair.key), step.episode, value, value);
  return pair.key;
}

/** `from + delta`, stopped at the last value (one decimal) that keeps the type. */
function withinType(data: GameData, type: RivalryType, from: number, delta: number): number {
  let value = round1(clamp(from + delta, -100, 100));
  const back = delta < 0 ? VALUE_STEP : -VALUE_STEP;
  while (value !== from && rivalryType(data, value) !== type) value = round1(value + back);
  return value;
}

/** true: it was trouble. */
function minorEpisode(world: World, data: GameData, key: string): boolean {
  const { events, evolution } = data.balance.rivals;
  const [a, b] = pairIds(key);
  const { value, base, type } = getRivalry(world, data, a, b);
  if (type === 'neutral') return false;
  if (lot(world.seed, world.date, lotKey('rivals', 'episode'), key) >= evolution.episodeChance[type]) return false;
  const kind = type === 'friendly' || type === 'twinned' ? 'visit' : 'incident';
  const fx = events[kind];
  const nextValue = withinType(data, type, value, fx.value);
  recordEpisode(world, data, a, b, kind, nextValue, withinType(data, type, base, fx.base));
  return kind === 'incident';
}

/** Returns the pairs with trouble this month. */
export function evolveRivalries(world: World, data: GameData): string[] {
  const met = pairsMet(world, data);
  const turned = new Set<string | null>();
  for (const turn of turnsOfMonth(data, world.seed, world.season, month(world.date)))
    turned.add(makeTurn(world, data, met, turn));
  // One story a month for each pair: no trouble the day two fanbases make peace.
  return met.filter((key) => !turned.has(key) && minorEpisode(world, data, key));
}
