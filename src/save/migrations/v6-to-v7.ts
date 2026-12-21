import { getGameData } from '@/data';
import { emptyClashesState } from '@/sim/clashes/types';
import { startingInventory } from '@/sim/group/inventory';
import { emptyLawState } from '@/sim/law/types';
import { seedRivalries } from '@/sim/rivals/relations';
import { emptyTripsState } from '@/sim/trips/types';
import type { World } from '@/core/world';
import type { RawWorld, SaveMigration } from './types';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * v6 (M4b) -> v7 (M5): rivalries (seed of world/rivalries.json), clashes, law (questore at
 * balance law.questore.initial), trips; every group gets the starting inventory, its pezza
 * held and no captured banners; aggregate groups hold their pezza; plans and live panels get
 * the carried-material fields (nothing carried, no pyro available to a panel already running).
 * Pure and deterministic, no RNG.
 */
export const v6ToV7: SaveMigration = {
  from: 6,
  description: 'Rivalries, clashes, law, trips, group inventory and pezza',
  migrate(raw: RawWorld): RawWorld {
    const data = getGameData();
    const w = structuredClone(raw) as Loose;
    if (!w.rivalries) {
      w.rivalries = {};
      seedRivalries(w as unknown as World, data);
    }
    w.clashes ??= emptyClashesState();
    w.law ??= emptyLawState(w.date as string, data.balance.law.questore.initial);
    w.trips ??= emptyTripsState();
    for (const g of Object.values((w.groups ?? {}) as Record<string, Loose>)) {
      g.inventory ??= startingInventory(data, { hq: g.hq ?? null });
      g.historicBanner ??= { state: 'held', holder: null, since: null };
      g.capturedBanners ??= [];
    }
    for (const fb of Object.values((w.fanbases ?? {}) as Record<string, Loose>))
      for (const a of (fb.aggregateGroups ?? []) as Loose[]) a.bannerHeld ??= true;
    for (const plan of Object.values((w.matchdayPlans ?? {}) as Record<string, Loose>)) {
      plan.carried ??= {};
      if (plan.prematch) plan.prematch.carried ??= [];
      if (plan.live) plan.live.itemsUsed ??= {};
    }
    const panel = (w.liveMatch as Loose | null)?.panel as Loose | undefined;
    if (panel) {
      panel.setup.items ??= [];
      panel.summary.itemsUsed ??= {};
    }
    return w;
  },
};
