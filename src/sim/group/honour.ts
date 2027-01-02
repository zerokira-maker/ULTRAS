/**
 * Honour of a group: how it behaves towards the others, not how strong it is. 0-100, 50 for who never did anything.
 * The only writer. It belongs to the group, never to the protagonist. Detailed and aggregate groups alike: whoever leads
 * them pays the same. Rules and numbers: src/data/schemas/honourBalance.ts. No RNG.
 *
 *   honourOf(data, group)                      the value; who has no state is neutral
 *   honourPull(data, group)                    -1..1, 0 when neutral: what the small weights multiply
 *   honourWord(data, value)                    how it is said of the others
 *   changeHonour(world, data, group, kind)     a deed: returns what it really moved (the month has a ceiling)
 *   inheritHonour(world, data, group, value)   a split, a group born again
 *   recentDeed(world, group, kinds, days)      the last one of these, for the events
 *   clashHonour(data, side)                    the reason of a side of a clash, null = none
 *   driftHonour(world, data)                   monthly (curva system): everybody back towards neutral
 */
import { diffDays, type GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { HonourKind, HonourWord } from '@/data/schemas/honourBalance';
import { clamp, round1 } from '@/sim/football/math';
import { approach } from './standing';

/** Labels: honourUi.kind.<kind>. */
export interface HonourReason {
  kind: HonourKind;
  /** What it moved, after the ceiling of the month. */
  delta: number;
  date: GameDate;
  /** The other fanbase, when there is one. */
  clubId?: string;
}

/** Group.honour and AggregateGroup.honour. Absent until the first deed: neutral. */
export interface HonourState {
  value: number;
  /** Newest last, at most balance honour.reasonsMax. */
  reasons: HonourReason[];
  /** 'YYYY-MM' of the last deed and how much the deeds of that month have moved, net. */
  month: string;
  moved: number;
}

export interface WithHonour {
  honour?: HonourState;
}

export function honourOf(data: GameData, group: WithHonour | null | undefined): number {
  return group?.honour?.value ?? data.balance.honour.neutral;
}

export function honourPull(data: GameData, group: WithHonour | null | undefined): number {
  const { neutral } = data.balance.honour;
  return clamp((honourOf(data, group) - neutral) / neutral, -1, 1);
}

export function honourWord(data: GameData, value: number): HonourWord {
  const w = data.balance.honour.words;
  if (value <= w.none) return 'none';
  if (value <= w.poor) return 'poor';
  return value >= w.high ? 'high' : value >= w.good ? 'good' : 'plain';
}

export function changeHonour(
  world: World,
  data: GameData,
  group: WithHonour,
  kind: HonourKind,
  { clubId, scale = 1, quiet = false }: { clubId?: string; scale?: number; /** Not one of the deeds it is remembered for. */ quiet?: boolean } = {},
): number {
  const cfg = data.balance.honour;
  const month = world.date.slice(0, 7);
  const h = (group.honour ??= { value: cfg.neutral, reasons: [], month, moved: 0 });
  if (h.month !== month) Object.assign(h, { month, moved: 0 });
  // The ceiling first, then the ends of the scale: what the scale swallows does not use up the month.
  const moved = clamp(h.moved + cfg.deeds[kind] * scale, -cfg.monthMax, cfg.monthMax);
  const before = h.value;
  h.value = round1(clamp(before + moved - h.moved, 0, 100));
  const delta = round1(h.value - before);
  h.moved = round1(h.moved + delta);
  if (quiet) return delta;
  h.reasons.push({ kind, delta, date: world.date, ...(clubId && { clubId }) });
  if (h.reasons.length > cfg.reasonsMax) h.reasons.splice(0, h.reasons.length - cfg.reasonsMax);
  return delta;
}

/** A group born out of another one: `inherit` of how far that one stood from neutral, none of its deeds. */
export function inheritHonour(world: World, data: GameData, group: WithHonour, value: number): void {
  const { neutral, inherit } = data.balance.honour;
  if (value !== neutral) group.honour = { value: round1(neutral + (value - neutral) * inherit), reasons: [], month: world.date.slice(0, 7), moved: 0 };
}

export function recentDeed(
  world: Pick<World, 'date'>,
  group: WithHonour | null | undefined,
  kinds: readonly HonourKind[],
  withinDays: number,
): HonourReason | null {
  return group?.honour?.reasons.findLast((r) => kinds.includes(r.kind) && diffDays(r.date, world.date) <= withinDays) ?? null;
}

/** One side of a fight that has been fought to the end. */
export interface ClashSide {
  /** Everybody on this side and on the other one, allies included. */
  numbers: number;
  against: number;
  ambush: boolean;
  won: boolean;
  fled: boolean;
}

export function clashHonour(data: GameData, s: ClashSide): HonourKind | null {
  const cfg = data.balance.honour.clash;
  const ratio = s.numbers / Math.max(1, s.against);
  if (s.ambush) return ratio <= cfg.underdog ? 'ambushUnderdog' : 'ambush';
  if (s.won && ratio >= cfg.outnumbered) return 'outnumbered';
  if (s.fled || ratio > cfg.fair) return null;
  return ratio <= cfg.underdog ? 'braveFight' : 'fairFight';
}

/** Won with the numbers or by surprise: what was taken is worth less. */
export const isUnequal = (kind: HonourKind | null): boolean => kind === 'outnumbered' || kind === 'ambush';

/** A group of any curva with its honour, detailed or not. */
export function groupWithHonour(world: World, clubId: string, groupId: string): WithHonour | null {
  return world.groups[groupId] ?? world.fanbases[clubId]?.aggregateGroups.find((g) => g.id === groupId) ?? null;
}

/** The group that answers for a fanbase: the one that leads it. */
export function leadingGroup(world: World, clubId: string): WithHonour | null {
  const fb = world.fanbases[clubId];
  const id = fb?.hegemonGroupId ?? fb?.groupIds[0] ?? fb?.aggregateGroups[0]?.id;
  return (id ? groupWithHonour(world, clubId, id) : null) ?? fb?.aggregateGroups[0] ?? null;
}

export function driftHonour(world: World, data: GameData): void {
  const { neutral, driftRate } = data.balance.honour;
  const everybody: WithHonour[] = [
    ...Object.values(world.groups).filter((g) => !g.dissolvedOn),
    ...Object.values(world.fanbases).flatMap((fb) => fb.aggregateGroups),
  ];
  for (const { honour } of everybody) if (honour) honour.value = approach(honour.value, neutral, driftRate);
}
