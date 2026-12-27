/**
 * Politics system (sez. 22.2): the measures of the government. First of the morning, so the trips,
 * the gates and the events of the day already know them.
 */
import type { SimSystem } from '@/core/system';
import { endMeasures, politicsWeek } from './decide';

export const politicsSystem: SimSystem = {
  id: 'politics',
  onDayStart(ctx) {
    endMeasures(ctx);
    politicsWeek(ctx);
  },
};
