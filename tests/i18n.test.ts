import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import it_ from '@/i18n/it.json';
import en from '@/i18n/en.json';
import { INTERRUPT_REASONS } from '@/core/interrupts';
import { autosaveFrequencySchema } from '@/data/schemas/balance';

type Tree = { [k: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out.set(key, v);
    else for (const [kk, vv] of flatten(v, key)) out.set(kk, vv);
  }
  return out;
}

function listSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : listSources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const itKeys = flatten(it_ as Tree);
const enKeys = flatten(en as Tree);
// World flags that share a namespace prefix with i18n keys (clash.*, law.*): not texts.
const FLAG_LITERALS = new Set([
  'clash.today',
  'clash.outflow',
  'clash.pezzaLost',
  'law.convoked',
  // Lot salts of the curva (core/lots.ts).
  'curva.phase',
  'curva.aggregate',
  'curva.birth',
  'curva.ending',
  'curva.mediation',
  // Lot salts of the club.
  'club.slo',
  'club.answer',
  'club.talk',
  'club.breach',
  'club.turnover',
  'club.drop',
  'club.incident',
  // Lot salts of justice.
  'law.charged',
  'law.dismissal',
  'law.guilt',
  'law.conviction',
  'law.informer',
  'law.check',
  'law.clues',
  'law.confess',
  // On the day of a match outside the closed sector (sim/club/closure.ts).
  'club.outside',
  // Groups of variants, picked by resolveText and pushNews (sim/goals).
  'goalsMsg.proposed.title',
  'goalsMsg.proposed.body',
  'news.goals.reached',
]);
/** The names a text uses. How many times is not asked: English repeats a name where Italian needs no subject, so as not to guess a gender. */
const placeholders = (s: string) =>
  [...new Set([...s.matchAll(/\{(\w+)(?:, (?:(?:il|del|al|dal)_day|day|(?:il|del|al|dal|nel|sul)(?:_cap)?))?\}/g)].map((m) => m[1]!))].sort();

describe('i18n', () => {
  it('the English texts never use the formatters that add an Italian article', () => {
    const wrong = [...enKeys]
      .filter(([, v]) => /\{\w+, (?:il|del|al|dal|nel|sul)(?:_|\})/.test(v))
      .map(([k]) => k);
    expect(wrong).toEqual([]);
  });

  it('it.json and en.json have the same keys', () => {
    expect([...enKeys.keys()].sort()).toEqual([...itKeys.keys()].sort());
  });

  it('translations are non-empty and use the same placeholders', () => {
    for (const [key, value] of itKeys) {
      expect(value.trim(), key).not.toBe('');
      expect(placeholders(enKeys.get(key) ?? ''), key).toEqual(placeholders(value));
    }
  });

  it('every key literal used in the source exists', () => {
    // A string literal starting with a top-level i18n namespace ("app.", "inbox."...) is a key.
    const namespaces = Object.keys(it_).join('|');
    const re = new RegExp(`['"\`]((?:${namespaces})\\.[A-Za-z0-9_.]+)['"\`]`, 'g');
    const missing: string[] = [];
    let found = 0;
    for (const file of listSources(join(process.cwd(), 'src'))) {
      for (const m of readFileSync(file, 'utf8').matchAll(re)) {
        const key = m[1] as string;
        found += 1;
        if (!key.endsWith('.') && !FLAG_LITERALS.has(key) && !itKeys.has(key)) missing.push(`${file}: ${key}`);
      }
    }
    expect(found).toBeGreaterThan(5);
    expect(missing).toEqual([]);
  });

  it('dynamic keys exist (interrupts, autosave options)', () => {
    for (const reason of INTERRUPT_REASONS) expect(itKeys.has(`interrupt.${reason}`), reason).toBe(true);
    for (const f of autosaveFrequencySchema.options)
      expect(itKeys.has(`settings.autosave.${f}`), f).toBe(true);
  });
});
