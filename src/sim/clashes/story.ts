/** View of how a clash went, for the message that tells it (read-only). */
import type { World } from '@/core/world';
import type { ClashPhaseResult, ClashRecord, ClashResolution, LootEntry } from './types';

export interface ClashStoryView {
  resolution: ClashResolution;
  place: ClashRecord['context']['place'];
  ownNumbers: number;
  opponentNumbers: number;
  phases: ClashPhaseResult[];
  respect: number;
  reputation: number;
  lost: LootEntry[];
  honour: ClashRecord['honour'] | null;
}

/** Null for the clashes of older saves, for those too old to be kept and where nobody fought. */
export function getClashStory(world: World, clashId: string): ClashStoryView | null {
  const r =
    world.clashes.history.find((c) => c.id === clashId) ?? world.clashes.pending.find((c) => c.record?.id === clashId)?.record;
  if (!r?.phases) return null;
  return {
    resolution: r.resolution,
    place: r.context.place,
    ownNumbers: r.context.ownNumbers,
    opponentNumbers: r.context.opponentNumbers,
    phases: r.phases,
    respect: r.respect,
    reputation: r.reputation,
    lost: r.lost,
    honour: r.honour ?? null,
  };
}
