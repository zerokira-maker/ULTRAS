import type { TFunction } from 'i18next';
import type { StopReason } from '@/core/interrupts';
import type { Language } from '@/i18n';
import type { Gender } from '@/data/schemas/people';
import type { MatchPlanView } from '@/sim/career/views';
import type { WeatherImpact } from '@/sim/weather/effects';
import type { WeatherView } from '@/sim/weather/views';
import { formatCurrency } from '../format';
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

/** "Oggi", "Domani", "Tra 5 giorni". */
export function whenText(t: TFunction, days: number): string {
  if (days <= 0) return t('homeExt.in.today');
  return days === 1 ? t('homeExt.in.tomorrow') : t('homeExt.in.days', { days });
}

/** "Sei libero", or what could keep him away from the match. */
export function commitmentText(t: TFunction, c: MatchPlanView['commitment'], gender: Gender, language: Language): string {
  return t(`homeExt.commitment.${c.kind}`, { lost: formatCurrency(c.lost, language), me: gender });
}

export function useLanguage() {
  return usePrefs((s) => s.language);
}
