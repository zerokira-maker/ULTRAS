/**
 * Neighbourhoods offered for a city of residence (world/neighbourhoods.json).
 * Pure: used by the new game form and by the engine's setup validation.
 */
export interface NeighbourhoodsData {
  /** Zone ids offered for club cities with no list of their own (i18n: neighbourhood.<id>). */
  generic: readonly string[];
  /** City name (as in world/clubs.json) -> neighbourhood names. */
  cities: Readonly<Record<string, readonly string[]>>;
}

export interface CityNeighbourhoods {
  /** Canonical spelling of the city. */
  city: string;
  options: readonly string[];
}

/** Null when the typed city is not a club city: no neighbourhood can be chosen there. */
export function neighbourhoodsOf(
  data: NeighbourhoodsData,
  clubs: ReadonlyArray<{ city: string }>,
  city: string,
): CityNeighbourhoods | null {
  const wanted = city.trim().toLowerCase();
  const known = clubs.find((c) => c.city.toLowerCase() === wanted)?.city;
  if (known === undefined) return null;
  return { city: known, options: data.cities[known] ?? data.generic };
}
