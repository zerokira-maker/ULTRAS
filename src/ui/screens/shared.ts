import type { TFunction } from 'i18next';
import type { StopReason } from '@/core/interrupts';
import { usePrefs } from '../prefs';

export function stopReasonLabel(t: TFunction, reason: StopReason): string {
  return reason === 'maxDays' ? t('stop.maxDays') : t(`interrupt.${reason}`);
}

export function useLanguage() {
  return usePrefs((s) => s.language);
}
