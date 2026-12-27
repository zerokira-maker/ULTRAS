/**
 * Dates inside texts: "{due, day}" -> "30 settembre 2026". The Italian texts
 * also put the article here, because it elides before 8 and 11:
 * "{due, il_day}" -> "l'8 ottobre 2026". A value that is not a game date
 * ('YYYY-MM-DD') was already formatted by the UI and only gets the article.
 */
import { formatDate } from '@/ui/format';

const FORMS: Record<string, { plain: string; elided: string }> = {
  day: { plain: '', elided: '' },
  il_day: { plain: 'il ', elided: "l'" },
  del_day: { plain: 'del ', elided: "dell'" },
  al_day: { plain: 'al ', elided: "all'" },
  dal_day: { plain: 'dal ', elided: "dall'" },
};

export const DATE_FORMATS = Object.keys(FORMS);

export function withDate(value: string, format: string, language: string): string {
  if (!value) return '';
  const italian = language.startsWith('it');
  let text = /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value, italian ? 'it' : 'en', false) : value;
  if (italian) text = text.replace(/^1 /, '1º ');
  const form = FORMS[format] ?? { plain: '', elided: '' };
  return (/^(8|11) /.test(text) ? form.elided : form.plain) + text;
}
