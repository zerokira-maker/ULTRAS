import type { TFunction } from 'i18next';
import type { StopReason } from '@/core/interrupts';
import type { WeatherImpact } from '@/sim/weather/effects';
import type { WeatherView } from '@/sim/weather/views';
import { usePrefs } from '../prefs';

/** Home: a decision to take has the focus before anything else. */
export const FIRST_DECISION_KEY = 'home-first-decision';

export function stopReasonLabel(t: TFunction, reason: StopReason): string {
  return reason === 'maxDays' ? t('stop.maxDays') : t(`interrupt.${reason}`);
}

/** "Pioggia, 8°, vento forte". */
export function weatherText(t: TFunction, w: WeatherView): string {
  const text = t('weatherUi.line', { sky: t(`weatherUi.sky.${w.sky}`), temp: w.temp });
  return w.windy ? `${text}, ${t('weatherUi.windy')}` : text;
}

/** The weather of a match to come: what is certain, a forecast that can change, or nothing known yet. */
export function forecastText(t: TFunction, w: WeatherView | null): string {
  if (!w) return t('weatherUi.unknown');
  return t(w.certain ? 'weatherUi.certain' : 'weatherUi.uncertain', { city: w.city, weather: weatherText(t, w) });
}

/** What the weather and the hour take away from our curva; empty when nothing. */
export function impactText(t: TFunction, i: WeatherImpact): string {
  const parts = (['presence', 'energy', 'flags'] as const).filter((k) => i[k] !== 0).map((k) => t(`weatherUi.effect.${k}`, { value: i[k] }));
  return parts.length > 0 ? t('weatherUi.effect.line', { list: parts.join(', ') }) : '';
}

export function useLanguage() {
  return usePrefs((s) => s.language);
}
