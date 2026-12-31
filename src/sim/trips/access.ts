import type { SimContext } from '@/core/system';
import { canEditPart } from '@/sim/support/plan';

/** Is the plan of this trip up to the protagonist (sim/career/powers.ts). */
export const canEditTrip = (ctx: Pick<SimContext, 'world' | 'data'>, matchId: string): boolean =>
  canEditPart(ctx, 'trip', matchId);
