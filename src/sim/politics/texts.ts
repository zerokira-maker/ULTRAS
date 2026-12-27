/** Names in the texts of the measures. Places: 'in tutta Italia', 'in Lombardia', 'nel Lazio'. */
import type { TextParams, World } from '@/core/world';
import type { Measure } from './types';

const REGION = ['region'].join('.');

/** 'Emilia-Romagna' -> 'emilia-romagna': the key of its texts. */
export const regionId = (region: string): string => region.toLowerCase().replace(/[^a-z]+/g, '-');

export const whereKey = (region: string | null): string => (region === null ? 'politics.everywhere' : `${REGION}.${regionId(region)}`);

/** {measure} of the events: the last one announced. */
export function measureParams({ politics }: Pick<World, 'politics'>): TextParams {
  const last = politics.measures.at(-1);
  return last ? { measure: `$t(politics.kind.${last.kind}.name)` } : {};
}

export const whereParam = (m: Pick<Measure, 'region'>): string => `$t(${whereKey(m.region)})`;
