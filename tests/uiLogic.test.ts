import { describe, expect, it } from 'vitest';
import { createPrefsStore, parsePrefs, PREFS_STORAGE_KEY, DEFAULT_PREFS } from '@/ui/prefs';
import { formatCurrency, formatDate, formatMonth, formatSeason } from '@/ui/format';
import { MAX_SEED, parseSeed } from '@/ui/seed';
import { uiStore } from '@/ui/uiStore';
import it_ from '@/i18n/it.json';

describe('prefs', () => {
  it('falls back to defaults on bad input', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('not json')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"language":"fr","textScale":"huge"}')).toEqual(DEFAULT_PREFS);
  });

  it('persists changes', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const store = createPrefsStore(storage);
    store.getState().setPrefs({ language: 'en', textScale: 'large' });
    expect(JSON.parse(data.get(PREFS_STORAGE_KEY) ?? '{}')).toMatchObject({ language: 'en', textScale: 'large' });
    expect(createPrefsStore(storage).getState().language).toBe('en');
  });
});

describe('formatting', () => {
  it('formats dates, months and currency per language', () => {
    expect(formatDate('2026-07-01', 'it')).toBe('mercoledì 1 luglio 2026');
    expect(formatDate('2026-07-01', 'en', false)).toBe('July 1, 2026');
    expect(formatMonth(8, 'it')).toBe('agosto');
    expect(formatCurrency(1500, 'en')).toBe('€1,500');
    expect(formatCurrency(15000, 'it').replace(/\s/g, ' ')).toBe('15.000 €');
    expect(formatSeason(2026)).toBe('2026/27');
    expect(formatSeason(2099)).toBe('2099/00');
  });
});

describe('seed parsing', () => {
  it('accepts integers in range only', () => {
    expect(parseSeed(' 42 ')).toBe(42);
    expect(parseSeed(String(MAX_SEED))).toBe(MAX_SEED);
    expect(parseSeed(String(MAX_SEED + 1))).toBeNull();
    expect(parseSeed('')).toBeNull();
    expect(parseSeed('-1')).toBeNull();
    expect(parseSeed('1.5')).toBeNull();
  });
});

describe('ui store', () => {
  it('cycles sections with wrap-around', () => {
    uiStore.getState().setScreen('home');
    uiStore.getState().cycleScreen(-1);
    expect(uiStore.getState().screen).toBe('saves');
    uiStore.getState().cycleScreen(1);
    expect(uiStore.getState().screen).toBe('home');
  });
});

describe('ui i18n keys', () => {
  const has = (key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], it_) !== undefined;
  it('dynamic keys used by the screens exist', () => {
    const keys = [
      ...['home', 'inbox', 'settings', 'saves'].map((s) => `nav.${s}`),
      ...['it', 'en'].map((l) => `settings.languageName.${l}`),
      ...['normal', 'large', 'xlarge'].map((s) => `settings.textSizeOption.${s}`),
      ...['slow', 'normal', 'fast'].map((s) => `settings.matchSpeedOption.${s}`),
      ...['info', 'news', 'decision'].map((k) => `inbox.kind.${k}`),
      ...['match', 'deadline'].map((k) => `agenda.${k}`),
      ...['move', 'confirm', 'back', 'tabs', 'continue', 'inbox'].flatMap((r) =>
        ['label', 'keyboard', 'gamepad'].map((c) => `controls.${r}.${c}`),
      ),
    ];
    expect(keys.filter((k) => !has(k))).toEqual([]);
  });
});

