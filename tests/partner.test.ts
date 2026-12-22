/** Partner events only happen to a protagonist who has a partner (sez. 9.3). */
import { describe, expect, it } from 'vitest';
import { weekday } from '@/core/date';
import { eventDef, prepareEvent } from '@/sim/events/engine';
import { getProtagonist } from '@/sim/members/people';
import type { Protagonist } from '@/sim/members/types';
import { realData, testContext, type TestContext } from './helpers';

const data = realData();

/** Puts the world in a state where every other condition of the event holds. */
const SETUPS: Record<string, (ctx: TestContext) => void> = {
  'partner-sunday': (ctx) => {
    const match = ctx.world.agenda.find((a) => a.kind === 'match' && [0, 6].includes(weekday(a.date)));
    ctx.setDate(match!.date);
  },
  'partner-meets-curva': (ctx) => {
    const p = getProtagonist(ctx.world);
    p.roles = ['sympathizer'];
    p.career.hubVisits.lastOn = ctx.world.date;
  },
};

function eligible(id: string, partner: Protagonist['personalLife']['partner']): boolean {
  const ctx = testContext(data, 3);
  getProtagonist(ctx.world).personalLife.partner = partner;
  SETUPS[id]!(ctx);
  return prepareEvent(ctx, eventDef(data, id)!) !== null;
}

describe('partner events', () => {
  it('cover every event that touches the partner', () => {
    const ids = data.events.filter((e) => JSON.stringify(e).includes('partnerSatisfaction')).map((e) => e.id);
    expect(ids.sort()).toEqual(Object.keys(SETUPS).sort());
  });

  it.each(Object.keys(SETUPS))('%s can happen with a partner', (id) => {
    expect(eligible(id, 'partner')).toBe(true);
    expect(eligible(id, 'married')).toBe(true);
  });

  it.each(Object.keys(SETUPS))('%s never happens to a single protagonist', (id) => {
    expect(eligible(id, 'none')).toBe(false);
  });
});
