import { beforeAll, describe, expect, it } from 'vitest';
import i18next, { initI18n } from '@/i18n';
import itTexts from '@/i18n/it.json';
import { realData } from './helpers';

const clubNames = realData().world.clubs.clubs.map((c) => c.name);

/** Keys of the Italian texts that name a club through a placeholder. */
function keysWithClub(node: object, prefix = ''): string[] {
  return Object.entries(node).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v !== 'string') return keysWithClub(v as object, key);
    return /\{(club|opponent)\b/.test(v) ? [key] : [];
  });
}

/** A masculine article before a name that starts with a vowel sound or takes the feminine. */
const WRONG = /(?<![\p{L}’'])(il|del|al|dal|sul|nel) (AC|AS|US|FC|SS|SC|[AEIOU]\p{Ll}+|Virtus|Vis)(?![\p{L}])/iu;

/** "a, di, da, su" must merge with the article: "all'AC", "della SS", never "a AC". */
const BARE = new RegExp(
  `(?<![\\p{L}'’])(a|di|da|su) (${clubNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!-)`,
  'iu',
);

describe('articles before club names', () => {
  beforeAll(async () => {
    await initI18n('it');
  });

  it('picks the article of the club', () => {
    const fine = (club: string) => i18next.t('inbox.matchday.sanction.fine.body', { club, amount: 100 });
    expect(fine('AC Genuense')).toContain("l'AC Genuense");
    expect(fine('SS Atalanda')).toContain('la SS Atalanda');
    expect(fine('Patavium Calcio')).toContain('il Patavium Calcio');
  });

  it('reads well for every club', () => {
    const bad: string[] = [];
    for (const key of keysWithClub(itTexts)) {
      for (const name of clubNames) {
        const text = i18next.t(key, { club: name, opponent: name });
        const hit = WRONG.exec(text) ?? BARE.exec(text);
        if (hit) {
          bad.push(`${key}: ${text.slice(Math.max(0, hit.index - 20), hit.index + 30)}`);
          break;
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
