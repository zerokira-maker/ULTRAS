/** Colour bands of the values (sez. 26: colour-coded grid), from presentation/interface.json. */
import { PRESENTATION } from '@/data/presentation';

export const BANDS = ['poor', 'low', 'mid', 'good', 'high'] as const;
export type Band = (typeof BANDS)[number];
/** Attributes 1-20, percentages 0-100, relations from -100 to 100. */
export type BandScale = keyof typeof PRESENTATION.interface.bands;

export function bandOf(value: number, scale: BandScale): Band {
  return BANDS[PRESENTATION.interface.bands[scale].filter((from) => value >= from).length] as Band;
}
