import type { RawWorld, SaveMigration } from './types';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * v10 (M7) -> v11 (M7): what the protagonist has already paid for a match to come. Older careers have paid nothing
 * ahead: tickets bought in an event before were not tied to a match.
 * Pure and deterministic, no RNG.
 */
export const v10ToV11: SaveMigration = {
  from: 10,
  description: 'Matches paid ahead',
  migrate(raw: RawWorld): RawWorld {
    const w = structuredClone(raw) as Loose;
    w.members[w.protagonistId].career.paidAhead ??= {};
    return w;
  },
};
