/** What a campaign that won something changes for a while (balance movement.relief). Pure reads; neutral without one. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { MeasureKind } from '@/data/schemas/politicsBalance';
import type { MovementRelief } from './types';

type Now = Pick<World, 'date' | 'movement'>;

const reliefOf = (world: Now, cause: MovementRelief['cause']): MovementRelief | null => {
  const r = world.movement?.relief;
  return r && r.cause === cause && r.until >= world.date ? r : null;
};

/** What a ticket at home costs the protagonist. */
export function easedTicket(world: Now, data: GameData, price: number): number {
  const r = reliefOf(world, 'prices');
  return r ? Math.round(price * data.balance.movement.relief.tickets[r.outcome]) : price;
}

/** Times the people of our curva at a home match. */
export function easedTurnout(world: Now, data: GameData): number {
  const r = reliefOf(world, 'tv');
  return r ? data.balance.movement.relief.turnout[r.outcome] : 1;
}

/** Times the weight of a measure in the next decisions of the government. */
export function easedMeasure(world: Now, data: GameData, kind: MeasureKind): number {
  const { causes, relief } = data.balance.movement;
  for (const cause of ['card', 'guests'] as const) {
    const r = causes.measures[cause].includes(kind) ? reliefOf(world, cause) : null;
    if (r) return relief.kinds[r.outcome];
  }
  return 1;
}
