/**
 * Fanbase relations (sez. 14). Formulas in src/data/schemas/rivalsBalance.ts. No RNG.
 *
 *   getRivalry(world, data, a, b)          value/type/base of any pair (stored or baseline)
 *   changeRivalry(world, data, a, b, kind, scale?)   an event between the two fanbases
 *   twinnedClubs / rivalClubs / strongestRival        query helpers (reinforcements, events)
 *   seedRivalries(world, data)             new game: src/data/world/rivalries.json
 *   driftRivalries(world, data)            monthly (rivals system)
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubDistanceKm } from '@/sim/career/attendance';
import { clubDef, hasClub } from '@/sim/football/defs';
import { clamp, round1 } from '@/sim/football/math';
import { ideologyDistance } from '@/sim/ideology/math';
import { pairKey } from '@/sim/members/relations';
import type { Rivalry, RivalryEventKind, RivalryType } from './types';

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
  const r = ensureRivalry(world, data, a, b);
  const before = r.value;
  r.value = round1(clamp(r.value + fx.value * scale, -100, 100));
  r.base = round1(clamp(r.base + fx.base * scale, -100, 100));
  r.type = rivalryType(data, r.value);
  const delta = round1(r.value - before);
  r.history.push({ date: world.date, kind, delta });
  const max = data.balance.rivals.maxHistory;
  if (r.history.length > max) r.history.splice(0, r.history.length - max);
  return delta;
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

/** Monthly: stored values drift back towards their base. */
export function driftRivalries(world: World, data: GameData): void {
  const rate = data.balance.rivals.driftRate;
  for (const r of Object.values(world.rivalries)) {
    r.value = round1(clamp(r.value + (r.base - r.value) * rate, -100, 100));
    r.type = rivalryType(data, r.value);
  }
}
