/**
 * i18next setup. Italian is the source language (sez. 26.1); English mirrors
 * the same keys (enforced by tests/i18n.test.ts).
 * Interpolation uses single braces, as in CLAUDE.md templates: "{member}".
 * Simulation texts (core/text.ts): params.context = 'm' | 'f' selects key_f,
 * params.count selects plurals, "{friend_g, gender(m: il tuo amico; f: la tua amica)}"
 * agrees a secondary person (formatter below), "$t(role.{roleId}.name)" nests content names,
 * both inside a template and inside a param value.
 */
import i18next, { type PostProcessorModule } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { OWN_NAME } from '@/core/text';
import it from './it.json';
import en from './en.json';
import { ARTICLE_FORMATS, withArticle } from './articles';
import { DATE_FORMATS, withDate } from './dates';

export const LANGUAGES = ['it', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'it';

/** Without the stories of «Imprese» (ventures.ts): they are a file of their own, so that the main one stays small. */
export const resources = {
  it: { translation: it },
  en: { translation: en },
} as const;

/**
 * `gender` formatter: picks the option named by the value ('m' / 'f'), default 'm'.
 * Article formatters ({club, del}): see articles.ts. Date formatters ({due, il_day}): see dates.ts.
 */
export function registerFormatters(instance: typeof i18next): void {
  instance.services.formatter?.add(
    'gender',
    (value: unknown, _lng: string | undefined, options: Record<string, unknown>) => {
      const pick = options[String(value)] ?? options.m ?? '';
      return String(pick);
    },
  );
  for (const format of ARTICLE_FORMATS) {
    instance.services.formatter?.add(format, (value: unknown) => withArticle(String(value), format));
  }
  for (const format of DATE_FORMATS) {
    instance.services.formatter?.add(format, (value: unknown, lng: string | undefined) =>
      withDate(String(value ?? ''), format, lng ?? DEFAULT_LANGUAGE),
    );
  }
}

/** "il gruppo {group}" with a group called «Gruppo Caruggi»; in English "the {group} banner", "a {group} card" with «The Bozyz»: the word is said once. */
const groupNames: PostProcessorModule = {
  type: 'postProcessor',
  name: 'groupNames',
  process: (value: string, _key, options: { lng?: string }, translator: { language?: string }) => {
    if (typeof value !== 'string') return value;
    const once = value.replace(/\bgruppo (?=Gruppo )/gi, '');
    // Only in English: the Italian "a" is a preposition ("in mano a The Bozyz").
    return (options.lng ?? translator.language) === 'en' ? once.replace(/\bthe (?=The )/gi, '').replace(/\b(an?) The /gi, '$1 ') : once;
  },
};

/** Somebody of a story of «Imprese» has the first name of the protagonist (params.alias, "from>to"): he goes by another one. */
const namesakes: PostProcessorModule = {
  type: 'postProcessor',
  name: 'namesakes',
  process: (value: string, _key, options: { alias?: string }) => {
    if (typeof value !== 'string' || !options.alias) return value;
    const [from = '', to = ''] = options.alias.split('>');
    return value.replace(new RegExp(`(?<!\\p{L})${from}(?![\\p{L}${OWN_NAME}])`, 'gu'), to).replaceAll(OWN_NAME, '');
  },
};

export async function initI18n(language: Language = DEFAULT_LANGUAGE): Promise<typeof i18next> {
  const { VENTURE_TEXTS } = await import('./ventures');
  await i18next.use(initReactI18next).use(groupNames).use(namesakes).init({
    resources: {
      it: { translation: { ...it, ...VENTURE_TEXTS.it } },
      en: { translation: { ...en, ...VENTURE_TEXTS.en } },
    },
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    // skipOnVariables off: params may carry content references, e.g. { place: "$t(clash.place.station)" }.
    interpolation: { prefix: '{', suffix: '}', escapeValue: false, skipOnVariables: false },
    returnNull: false,
    postProcess: [groupNames.name, namesakes.name],
  });
  registerFormatters(i18next);
  return i18next;
}

export default i18next;
