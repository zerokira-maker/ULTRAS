/**
 * How much who gives the tasks counts on him (career.trust, 0-100; missing = balance tasks.trust.start).
 *
 *   recordTask       a task closed: trust of who gave it, and the streak of the ones done or missed
 *   stakesOf         an important assignment goes to who has earned it: enough trust and a good streak
 *   trustTerm        -1..1, what it is worth in a candidacy decided or voted by them
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Effect } from '@/data/schemas/events';
import { clamp, round1 } from '@/sim/football/math';
import { getProtagonist } from '@/sim/members/people';
import type { TaskOutcome } from './types';

export type TrustLevel = 'none' | 'little' | 'some' | 'full';

export function trustOf(world: World, data: GameData, memberId: string): number {
  return getProtagonist(world).career.trust?.[memberId] ?? data.balance.career.tasks.trust.start;
}

export function trustLevel(data: GameData, trust: number): TrustLevel {
  const { none, some, full } = data.balance.career.tasks.trust.levels;
  return trust < none ? 'none' : trust < some ? 'little' : trust < full ? 'some' : 'full';
}

export function trustTerm(world: World, data: GameData, memberId: string): number {
  const { start } = data.balance.career.tasks.trust;
  return clamp((trustOf(world, data, memberId) - start) / 50, -1, 1);
}

export function stakesOf(world: World, data: GameData, assignedBy: string | null): 'high' | null {
  const cfg = data.balance.career.tasks.stakes;
  if (!assignedBy) return null;
  const streak = getProtagonist(world).career.taskStreak ?? 0;
  return trustOf(world, data, assignedBy) >= cfg.minTrust && streak >= cfg.minStreak ? 'high' : null;
}

/** Respect and relations of an important assignment weigh more, for better and for worse. */
export function weigh(data: GameData, effects: readonly Effect[], stakes: 'high' | undefined): Effect[] {
  if (!stakes) return [...effects];
  const { factor } = data.balance.career.tasks.stakes;
  return effects.map((e) =>
    (e.type === 'stat' && e.key === 'respect') || e.type === 'relation' ? { ...e, delta: round1(e.delta * factor) } : e,
  );
}

/** Returns what moved: points of trust and the streak now. */
export function recordTask(
  world: World,
  data: GameData,
  assignedBy: string | null,
  outcome: TaskOutcome,
  stakes: 'high' | undefined,
): { trust: number; streak: number } {
  const cfg = data.balance.career.tasks;
  const { career } = getProtagonist(world);
  // Saying no is not failing: it neither helps nor breaks a streak.
  const was = career.taskStreak ?? 0;
  const streak = outcome === 'declined' ? was : outcome === 'success' ? Math.max(0, was) + 1 : Math.min(0, was) - 1;
  career.taskStreak = streak;
  if (!assignedBy) return { trust: 0, streak };
  const before = trustOf(world, data, assignedBy);
  const after = round1(clamp(before + cfg.trust[outcome] * (stakes ? cfg.stakes.factor : 1), 0, 100));
  // Those who are no longer in the game are forgotten.
  const kept = Object.entries(career.trust ?? {}).filter(([id]) => world.members[id]);
  career.trust = { ...Object.fromEntries(kept), [assignedBy]: after };
  return { trust: round1(after - before), streak };
}
