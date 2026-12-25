import { addDays } from '@/core/date';
import type { World } from '@/core/world';
import { getGameData } from '@/data';
import { newTrial, workingDay } from '@/sim/law/trials';
import { emptySecurity } from '@/sim/law/types';
import type { Protagonist } from '@/sim/members/types';
import type { RawWorld, SaveMigration } from './types';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * v8 (M7) -> v9 (M7): trials, security of the group, last search at home. The protagonist's arrests that
 * were still open get a trial in the investigation from today, each with its own day (only here can he
 * have more than one). What happened to the members before stays as it is.
 * Pure and deterministic, no RNG.
 */
export const v8ToV9: SaveMigration = {
  from: 8,
  description: 'Trials, security of the group, searches at home',
  migrate(raw: RawWorld): RawWorld {
    const data = getGameData();
    const w = structuredClone(raw) as Loose;
    w.law.lastHomeSearch ??= null;
    w.law.security ??= emptySecurity();
    if (w.law.trials) return w;
    w.law.trials = [];
    const world = w as unknown as World;
    const p = world.members[world.protagonistId] as Protagonist;
    const taken = new Set<string>();
    for (const c of p.legalRecord ?? []) {
      if (c.kind !== 'arrest' || c.status !== 'open') continue;
      const trial = newTrial(world, data, p, 'arrest', c.id);
      while (taken.has(trial.nextOn)) trial.nextOn = workingDay(addDays(trial.nextOn, 1));
      taken.add(trial.nextOn);
      world.law.trials.push(trial);
    }
    return w;
  },
};
