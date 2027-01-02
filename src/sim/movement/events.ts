/** Conditions and effects of the events on the national campaign and on the truces (schemas/events.ts). */
import { diffDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, Effect } from '@/data/schemas/events';
import { activeTruce } from '@/sim/rivals/truces';
import { answerVote, push, startAsked, tire, withdraw } from './campaign';
import { causesNow, movementBlock, ourMovement } from './rules';

type Of<T extends { type: string }, K extends string> = Extract<T, { type: K }>;

const inRange = (v: number, min = 0, max = 100): boolean => v >= min && v <= max;

export function movementCondition(world: World, data: GameData, c: Of<Condition, 'movement' | 'movementOver'>): boolean {
  if (c.type === 'movementOver') {
    const last = world.movement?.last;
    if (!last || diffDays(last.on, world.date) > c.withinDays) return false;
    return !c.outcomes || c.outcomes.some((o) => o === last.outcome);
  }
  const m = ourMovement(world);
  if (c.on !== undefined && (m !== null) !== c.on) return false;
  if (c.open && (world.movement?.campaign || movementBlock(world, data) !== null)) return false;
  if (c.causes) {
    const causes = m ? [m.cause] : c.open ? causesNow(world, data).map((x) => x.cause) : [];
    if (!causes.some((x) => c.causes!.includes(x))) return false;
  }
  if (c.minSupport === undefined && c.maxSupport === undefined && c.minWear === undefined && c.maxWear === undefined) return true;
  return m !== null && inRange(m.support, c.minSupport, c.maxSupport) && inRange(m.wear, c.minWear, c.maxWear);
}

/** `opponent`: who the truce has to be with, null = anybody. */
export function truceCondition(world: World, c: Of<Condition, 'truce'>, opponent: string | null): boolean {
  const t = activeTruce(world);
  if (c.on) return t !== null && (c.with !== 'match' || t.clubId === opponent);
  if (c.with === 'match' ? t !== null && t.clubId === opponent : t !== null || !!world.truces?.ask) return false;
  if (c.endedWithin === undefined && c.brokenBy === undefined) return true;
  const last = world.truces?.last;
  if (!last || (c.with === 'match' && last.clubId !== opponent)) return false;
  return diffDays(last.endedOn, world.date) <= (c.endedWithin ?? Infinity) && (c.brokenBy === undefined || last.brokenBy === c.brokenBy);
}

export function applyMovementEffect(ctx: SimContext, e: Of<Effect, 'movement'>): void {
  if (e.op === 'start') startAsked(ctx);
  else if (e.op === 'vote') answerVote(ctx, e.vote ?? 'abstain');
  else if (e.op === 'push') push(ctx, e.delta ?? 0);
  else if (e.op === 'wear') tire(ctx, e.delta ?? 0);
  else withdraw(ctx);
}
