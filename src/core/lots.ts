/**
 * Salts of the pure lot() draws (sim/football/math.ts: lot(...parts) -> [0, 1) from a hash).
 * Lots never consume the RNG stream, so two systems drawing with the same parts would get
 * the same number: every salt lives here, one namespace per module, and tests/lots.test.ts
 * checks they are unique. Older salts keep their historic value (changing one reshuffles
 * saved games' outcomes); new ones use '<module>.<key>'.
 *
 * Usage: lot(world.seed, matchIdOrDate, lotKey('trips', 'draw'), ...parts).
 * Roller salts end with '-' and get an id appended (law/system.ts lotRoller).
 */
export const LOT_SALTS = {
  support: { carried: 'carried' },
  trips: { draw: 'trip', prescription: 'prescription', searchRoller: 'trip-' },
  law: {
    search: 'search',
    searchPlace: 'search-place',
    searchRoller: 'search-',
    convocation: 'convocation',
    questore: 'questore',
  },
  clashes: { participants: 'clashes.participants', contingent: 'clashes.contingent', ambush: 'clashes.ambush', allies: 'clashes.allies' },
} as const;

export type LotModule = keyof typeof LOT_SALTS;

export function lotKey<M extends LotModule>(module: M, key: keyof (typeof LOT_SALTS)[M]): string {
  return (LOT_SALTS[module] as Record<PropertyKey, string>)[key] as string;
}
