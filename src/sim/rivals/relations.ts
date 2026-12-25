/**
 * Fanbase relations (sez. 14). Formulas in src/data/schemas/rivalsBalance.ts. No RNG.
 *
 *   getRivalry(world, data, a, b)          value/type/base of any pair (stored or baseline)
 *   changeRivalry(world, data, a, b, kind, scale?)   an event between the two fanbases
 *   recordEpisode(world, data, a, b, kind, value, base)   the only writer of the history: it also
 *                                          notes the change of type (news.ts tells it)
 *   twinnedClubs / closestFriend / rivalClubs / strongestRival   query helpers (reinforcements, events)
 *   seedRivalries(world, data)             new game: src/data/world/rivalries.json
 *   driftRivalries(world, data)            monthly (rivals system), silent: no history
 * The twinnings of the followed fanbase are made and unmade by acts, never by the sum of favours or
 * by time (rivalsBalance.ts): recordEpisode and driftRivalries keep to it, setRivalry does not.
 * The pairs without the followed fanbase also evolve on their own: evolution.ts.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubDistanceKm } from '@/sim/career/attendance';
import { clubDef, hasClub } from '@/sim/football/defs';
import { clamp, round1 } from '@/sim/football/math';
import { ideologyDistance } from '@/sim/ideology/math';
import { pairKey } from '@/sim/members/relations';
import { RIVALRY_TYPES, type Rivalry, type RivalryEventKind, type RivalryType } from './types';

export interface RivalryView {
  value: number;
  type: RivalryType;
  base: number;
  /** false = baseline (nothing ever happened between them). */
  stored: boolean;
}

export function rivalryType(data: GameData, value: number): RivalryType {
  const t = data.balance.rivals.thresholds;
  if (value >= t.twinned) return 'twinned';
  if (value >= t.friendly) return 'friendly';
  if (value > t.rival) return 'neutral';
  if (value > t.hatred) return 'rival';
  return 'hatred';
}

/** Values keep one decimal: the smallest distance from a threshold. */
export const VALUE_STEP = 0.1;

/** Threshold between two neighbouring types. */
export function thresholdBetween(data: GameData, from: RivalryType, to: RivalryType): number {
  const t = data.balance.rivals.thresholds;
  const i = Math.min(RIVALRY_TYPES.indexOf(from), RIVALRY_TYPES.indexOf(to));
  return [t.twinned, t.friendly, t.rival, t.hatred][i]!;
}

/** Value of a pair nobody wrote yet: ideology affinity + geography (symmetric). */
export function baselineRivalry(world: World, data: GameData, a: string, b: string): number {
  if (a === b || !hasClub(data, a) || !hasClub(data, b)) return 0;
  const cfg = data.balance.rivals.baseline;
  const fa = world.fanbases[a]?.aggregate;
  const fb = world.fanbases[b]?.aggregate;
  let ideology = 0;
  if (fa && fb) {
    const d = ideologyDistance(fa.ideologyPosition, fb.ideologyPosition);
    ideology = cfg.ideologyWeight * (1 - d / 2) * ((fa.ideology.intensity * fb.ideology.intensity) / 10_000);
  }
  const geo =
    clubDef(data, a).city === clubDef(data, b).city
      ? cfg.sameCity
      : cfg.nearValue * Math.max(0, 1 - clubDistanceKm(data, a, b) / cfg.nearKm);
  return round1(clamp(ideology + geo, -cfg.cap, cfg.cap));
}

export function getRivalry(world: World, data: GameData, a: string, b: string): RivalryView {
  const r = world.rivalries[pairKey(a, b)];
  if (r) return { value: r.value, type: r.type, base: r.base, stored: true };
  const v = baselineRivalry(world, data, a, b);
  return { value: v, type: rivalryType(data, v), base: v, stored: false };
}

function ensureRivalry(world: World, data: GameData, a: string, b: string): Rivalry {
  const key = pairKey(a, b);
  let r = world.rivalries[key];
  if (!r) {
    const v = baselineRivalry(world, data, a, b);
    const [x, y] = a < b ? [a, b] : [b, a];
    r = { a: x, b: y, value: v, base: v, type: rivalryType(data, v), history: [] };
    world.rivalries[key] = r;
  }
  return r;
}

/** Sets a pair directly (seed, tests, scripted events). */
export function setRivalry(world: World, data: GameData, a: string, b: string, value: number, base = value): void {
  if (a === b) return;
  const r = ensureRivalry(world, data, a, b);
  r.value = round1(clamp(value, -100, 100));
  r.base = round1(clamp(base, -100, 100));
  r.type = rivalryType(data, r.value);
}

/** Acts somebody decided: the change of type they cause is always noted. */
const DELIBERATE: ReadonlySet<RivalryEventKind> = new Set(['pact', 'breakup']);

const isOurs = (world: World, r: Rivalry): boolean => r.a === world.followedClubId || r.b === world.followedClubId;

/** Highest value of a pair that is not twinned. */
const belowTwinned = (data: GameData): number => round1(data.balance.rivals.thresholds.twinned - VALUE_STEP);

/**
 * Writes an episode with the value and base it leads to. `change` is set when the type changes,
 * unless the last change on record already led there: after a clash a pair becomes 'hatred', the
 * monthly drift takes it back to 'rival' in silence, the next clash is not a new hatred. A pact or
 * a break is a deliberate act: its change is always set, like the end of a twinning of ours. For
 * our pairs only a pact makes a twin, and whoever is not one has a base below the threshold too.
 * Returns the value change.
 */
export function recordEpisode(
  world: World,
  data: GameData,
  a: string,
  b: string,
  kind: RivalryEventKind,
  value: number,
  base: number,
): number {
  const r = ensureRivalry(world, data, a, b);
  const { value: before, type: from } = r;
  r.value = round1(clamp(value, -100, 100));
  r.base = round1(clamp(base, -100, 100));
  const ours = isOurs(world, r);
  if (ours && kind !== 'pact' && from !== 'twinned') r.value = Math.min(r.value, belowTwinned(data));
  r.type = rivalryType(data, r.value);
  if (ours && r.type !== 'twinned') r.base = Math.min(r.base, belowTwinned(data));
  const delta = round1(r.value - before);
  const known = r.history.findLast((h) => h.change)?.change?.to;
  const always = DELIBERATE.has(kind) || (ours && from === 'twinned');
  const change = r.type !== from && (always || r.type !== known) ? { from, to: r.type } : null;
  r.history.push({ date: world.date, kind, delta, ...(change && { change }) });
  const max = data.balance.rivals.maxHistory;
  if (r.history.length > max) r.history.splice(0, r.history.length - max);
  return delta;
}

/**
 * Something happened between two fanbases. `scale` (0-1+) weighs the balance effect
 * (e.g. clash severity). Returns the value change.
 */
export function changeRivalry(
  world: World,
  data: GameData,
  a: string,
  b: string,
  kind: RivalryEventKind,
  scale = 1,
): number {
  if (a === b || !hasClub(data, a) || !hasClub(data, b)) return 0;
  const fx = data.balance.rivals.events[kind];
  const { value, base } = getRivalry(world, data, a, b);
  return recordEpisode(world, data, a, b, kind, value + fx.value * scale, base + fx.base * scale);
}

/** Stored pairs involving a club, as [otherClubId, rivalry]. Sorted by other club id. */
export function storedRivalriesOf(world: World, clubId: string): [string, Rivalry][] {
  const out: [string, Rivalry][] = [];
  for (const r of Object.values(world.rivalries)) {
    if (r.a === clubId) out.push([r.b, r]);
    else if (r.b === clubId) out.push([r.a, r]);
  }
  return out.sort((x, y) => (x[0] < y[0] ? -1 : 1));
}

/** Twinned fanbases of a club (reinforcements, hospitality). Baselines never reach 'twinned'. */
export function twinnedClubs(world: World, clubId: string): string[] {
  return storedRivalriesOf(world, clubId)
    .filter(([, r]) => r.type === 'twinned')
    .map(([id]) => id);
}

/** Best relation among the twinned and friendly fanbases of a club (ties: by id), null without friends. */
export function closestFriend(world: World, clubId: string): string | null {
  let best: [string, Rivalry] | null = null;
  for (const entry of storedRivalriesOf(world, clubId)) {
    const { type, value } = entry[1];
    if ((type === 'twinned' || type === 'friendly') && (!best || value > best[1].value)) best = entry;
  }
  return best?.[0] ?? null;
}

/** Rival or hated fanbases of a club, worst first. */
export function rivalClubs(world: World, clubId: string): string[] {
  return storedRivalriesOf(world, clubId)
    .filter(([, r]) => r.type === 'rival' || r.type === 'hatred')
    .sort((x, y) => x[1].value - y[1].value || (x[0] < y[0] ? -1 : 1))
    .map(([id]) => id);
}

export function strongestRival(world: World, clubId: string): string | null {
  return rivalClubs(world, clubId)[0] ?? null;
}

/** New game: writes the seed pairs of src/data/world/rivalries.json. */
export function seedRivalries(world: World, data: GameData): void {
  for (const s of data.world.rivalries.rivalries) {
    const value = s.value ?? data.balance.rivals.typeValues[s.type];
    setRivalry(world, data, s.a, s.b, value, value);
  }
}

/** Monthly: stored values drift back towards their base. Ours never enter or leave a twinning this way. */
export function driftRivalries(world: World, data: GameData): void {
  const rate = data.balance.rivals.driftRate;
  for (const r of Object.values(world.rivalries)) {
    const value = round1(clamp(r.value + (r.base - r.value) * rate, -100, 100));
    if (!isOurs(world, r)) r.value = value;
    else if (r.type === 'twinned') r.value = Math.max(value, data.balance.rivals.thresholds.twinned);
    else r.value = Math.min(value, belowTwinned(data));
    r.type = rivalryType(data, r.value);
  }
}
