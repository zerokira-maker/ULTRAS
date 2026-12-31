import type { WeatherView } from '@/sim/weather/views';
import { Icon } from './icons';
import { SKY_ICON } from './iconMap';

/** The weather before its words. Nothing while there is no forecast. */
export function SkyIcon({ weather, size = 20 }: { weather: WeatherView | null; size?: number }) {
  if (!weather) return null;
  return (
    <>
      <Icon name={SKY_ICON[weather.sky]} size={size} inline />
      {weather.windy && <Icon name="wind" size={size} inline />}
    </>
  );
}
