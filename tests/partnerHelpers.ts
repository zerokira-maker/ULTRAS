/** Shared by the partner tests. */
import { diffDays, weekday } from '@/core/date';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { getProtagonist } from '@/sim/members/people';
import type { PersonalLife, Protagonist } from '@/sim/members/types';
import { eventDef, resolveDecision, triggerEvent } from '@/sim/events/engine';
import { nextMatch } from '@/sim/events/context';
import { answerPending, realData, type TestContext } from './helpers';

/** Puts him in a couple with Giulia since the first day. */
export function together(ctx: Pick<TestContext, 'world'>, state: 'partner' | 'married', satisfaction = 60): Protagonist {
  const p = getProtagonist(ctx.world);
  const person = { firstName: 'Giulia', lastName: 'Serra', gender: 'f' as const };
  Object.assign(p.personalLife, { partner: state, person, since: ctx.world.date, partnerSatisfaction: satisfaction });
  return p;
}

export const partnerIn = (world: unknown): PersonalLife => getProtagonist(world as World).personalLife;

/** Days played before somebody can come along. */
export function daysBeforeMeeting(data: GameData): number {
  const day = eventDef(data, 'partner-meet')?.conditions.find((c) => c.type === 'daysPlayed');
  if (day?.type !== 'daysPlayed' || day.min === undefined) throw new Error('partner-meet has no first day');
  return day.min;
}

/** Message of the pending decision of an event. */
export function getSnapshotDecision(ctx: Pick<TestContext, 'world'>, eventId: string): string {
  const pending = ctx.world.events.pending.find((d) => d.eventId === eventId);
  if (!pending) throw new Error(`no pending decision for ${eventId}`);
  return pending.messageId;
}

/** A home match on a weekend, answered `choice` in partner-sunday: was he there? */
export function playMatchDay(choice: 'match' | 'stay'): { attended: boolean } {
  const data = realData();
  const engine = GameEngine.newGame(4, data, {}, {});
  const { ctx } = engine as unknown as { ctx: TestContext };
  const p = together(ctx, 'partner', 50);
  p.career.seasonTicketSeason = ctx.world.season;
  for (let i = 0; i < 120; i++) {
    while (answerPending(engine)) void 0;
    const next = nextMatch(ctx.world, data);
    if (next?.home && next.date === ctx.world.date && [0, 6].includes(weekday(next.date))) {
      p.personalLife.partnerSatisfaction = 50;
      if (!triggerEvent(ctx, 'partner-sunday', { force: true })) throw new Error('partner-sunday not eligible');
      resolveDecision(ctx, getSnapshotDecision(ctx, 'partner-sunday'), choice);
      const date = ctx.world.date;
      engine.advanceOneDay();
      const last = p.career.lastMatch;
      if (!last || diffDays(last.date, date) !== 0) throw new Error('match not played');
      return { attended: last.attended };
    }
    engine.advanceOneDay();
  }
  throw new Error('no weekend home match');
}
