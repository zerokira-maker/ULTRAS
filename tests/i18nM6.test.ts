import { describe, expect, it } from 'vitest';
import it_ from '@/i18n/it.json';
import en from '@/i18n/en.json';
import { contentTextKeys, walkEffects } from '@/data/contentRefs';
import { buildTextCatalog, hasTextKey, templateParams } from '@/data/textCatalog';
import { realData } from './helpers';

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

const itFlat = flatten(it_ as Tree);
const enFlat = flatten(en as Tree);
const data = realData();

/** Keys whose long text legitimately stays identical in both languages (proper nouns, placeholder-only strings). */
const IDENTICAL_ALLOWED = new Set<string>([
  'role.social-media-manager.name',
  'groupUi.voteLine',
  // "in" + a region that has no English name.
  'region.emilia-romagna',
  'region.friuli-venezia-giulia',
  'region.trentino-alto-adige',
  'region.basilicata',
]);
const MIN_LONG = 12;
/** A text made only of placeholders, references to other texts and punctuation has nothing to translate. */
const placeholderOnly = (s: string) =>
  s
    .replace(/\{[^}]*\}/g, '')
    .replace(/\$t\([^)]*\)/g, '')
    .replace(/[\s\W\d_]+/g, '') === '';

/** Gender selectors ({x_g, gender(...)}) exist only where the language needs agreement: ignore them. */
const bindings = (s: string) =>
  templateParams(s)
    .filter((p) => !p.endsWith('_g'))
    .sort()
    .join(',');

describe('M6 i18n parity', () => {
  it('it and en have the same set of keys', () => {
    const itKeys = [...itFlat.keys()];
    const enKeys = new Set(enFlat.keys());
    expect(itKeys.filter((k) => !enKeys.has(k))).toEqual([]);
    expect([...enKeys].filter((k) => !itFlat.has(k))).toEqual([]);
  });

  it('every key has the same placeholders in both languages', () => {
    const bad: string[] = [];
    for (const [key, text] of itFlat) {
      const other = enFlat.get(key);
      if (other === undefined) continue;
      const a = bindings(text);
      const b = bindings(other);
      if (a !== b) bad.push(`${key}: it{${a}} en{${b}}`);
    }
    expect(bad).toEqual([]);
  });

  it('no long text is left untranslated (identical in it and en)', () => {
    const same = [...itFlat]
      .filter(([k, v]) => v.length > MIN_LONG && enFlat.get(k) === v)
      .filter(([k, v]) => !IDENTICAL_ALLOWED.has(k) && !placeholderOnly(v))
      .map(([k]) => k);
    expect(same).toEqual([]);
  });

  it('every key referenced by content data exists in both languages', () => {
    const keys = contentTextKeys(data);
    expect(keys.length).toBeGreaterThan(500);
    const itCat = buildTextCatalog(it_);
    const enCat = buildTextCatalog(en);
    expect(keys.filter((k) => !hasTextKey(itCat, k))).toEqual([]);
    expect(keys.filter((k) => !hasTextKey(enCat, k))).toEqual([]);
  });

  it('variant groups have the same number of variants in both languages', () => {
    const itCat = buildTextCatalog(it_);
    const enCat = buildTextCatalog(en);
    const bad = Object.entries(itCat.variants)
      .filter(([k, n]) => enCat.variants[k] !== n)
      .map(([k, n]) => `${k}: it ${n} en ${enCat.variants[k] ?? 0}`);
    expect(bad).toEqual([]);
  });
});

describe('M6 minimum content volumes (CLAUDE.md sec. 26.1)', () => {
  /** Leaves of a variant group count as one text each; other leaves count as one. */
  function countLines(node: unknown): number {
    if (typeof node === 'string') return 1;
    if (node === null || typeof node !== 'object') return 0;
    return Object.values(node).reduce<number>((n, v) => n + countLines(v), 0);
  }

  it('events with choices >= 150', () => {
    expect(data.events.filter((e) => e.choices.length > 0).length).toBeGreaterThanOrEqual(150);
  });

  it('tasks >= 40', () => {
    expect(data.tasks.length).toBeGreaterThanOrEqual(40);
  });

  it('chants >= 40, choreographies >= 12, roles = 36', () => {
    expect(data.content.chants.chants.length).toBeGreaterThanOrEqual(40);
    expect(data.content.choreographies.choreographies.length).toBeGreaterThanOrEqual(12);
    expect(data.content.roles.roles).toHaveLength(36);
  });

  it('news templates >= 80', () => {
    const keys = new Set<string>();
    const collect = (effects: Parameters<typeof walkEffects>[0]) =>
      walkEffects(effects, (e) => {
        if (e.type === 'news') keys.add(e.key);
      });
    for (const e of data.events) collect([...e.effects, ...e.choices.flatMap((c) => c.effects)]);
    for (const t of data.tasks)
      collect([...t.approaches.flatMap((a) => [...a.success, ...a.failure]), ...(t.ignored ?? [])]);
    // News also come from the simulation code (clashes, trips): their bodies live under news.*.
    for (const k of Object.keys(it_.news as Tree)) keys.add(`news.${k}`);
    expect(keys.size).toBeGreaterThanOrEqual(80);
  });

  it('recurring inbox messages >= 60', () => {
    const messages = data.events.filter((e) => !e.silent && e.choices.length === 0);
    expect(messages.length).toBeGreaterThanOrEqual(60);
  });

  it('chronicle lines (variants) >= 400', () => {
    expect(countLines((it_ as Tree).chronicle)).toBeGreaterThanOrEqual(400);
  });
});
