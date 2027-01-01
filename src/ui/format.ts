/** Localized formatting (Intl). Game dates are 'YYYY-MM-DD' strings; they are shown in UTC to avoid time-zone drift. */
import type { Language } from '@/i18n';

function dateFromGame(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

export function formatDate(date: string, language: Language, withWeekday = true): string {
  return new Intl.DateTimeFormat(language, {
    timeZone: 'UTC',
    weekday: withWeekday ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dateFromGame(date));
}

export function formatShortDate(date: string, language: Language): string {
  return new Intl.DateTimeFormat(language, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(
    dateFromGame(date),
  );
}

/** "23 ago dom": the short date followed by the day of the week. */
export function formatShortDateWithDay(date: string, language: Language): string {
  const day = new Intl.DateTimeFormat(language, { timeZone: 'UTC', weekday: 'short' }).format(dateFromGame(date));
  return `${formatShortDate(date, language)} ${day}`;
}

/** Month name, month in 1-12. */
export function formatMonth(month: number, language: Language): string {
  return new Intl.DateTimeFormat(language, { timeZone: 'UTC', month: 'long' }).format(
    new Date(Date.UTC(2000, month - 1, 1)),
  );
}

/** "lug", month in 1-12. */
export function formatShortMonth(month: number, language: Language): string {
  return new Intl.DateTimeFormat(language, { timeZone: 'UTC', month: 'short' }).format(
    new Date(Date.UTC(2000, month - 1, 1)),
  );
}

/** "+120", "-60": for the cells of a table of movements. */
export function formatSigned(value: number, language: Language): string {
  return new Intl.NumberFormat(language, { signDisplay: 'exceptZero' }).format(value);
}

export function formatCurrency(amount: number, language: Language): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(value: number, language: Language): string {
  return new Intl.NumberFormat(language).format(value);
}

/** "A, B e C" */
export function formatList(items: readonly string[], language: Language): string {
  return new Intl.ListFormat(language, { type: 'conjunction' }).format(items);
}

/** Real-world timestamp (ms), for save slots. */
export function formatTimestamp(ms: number, language: Language): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms));
}

/** "1 gennaio 2027 alle ore 18:40", in the time of the computer. */
export function formatLongTimestamp(ms: number, language: Language): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(ms));
}

/** "2026/27" */
export function formatSeason(season: number): string {
  return `${season}/${String((season + 1) % 100).padStart(2, '0')}`;
}
