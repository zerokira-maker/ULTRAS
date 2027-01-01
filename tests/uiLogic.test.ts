import type { CommitmentKind } from '@/sim/career/work';
import { describe, expect, it } from 'vitest';
import {
  createPrefsStore,
  DEFAULT_PREFS,
  EFFECT_LEVELS,
  isMotionReduced,
  MATCH_SPEEDS,
  MATCH_VIEWS,
  MOTIONS,
  SHOT_VIEWS,
  parsePrefs,
  PREFS_STORAGE_KEY,
  QUALITIES,
  SOUND_STATES,
  stepVolume,
  VOLUME_PREFS,
} from '@/ui/prefs';
import { SOUND_NAMES } from '@/data/schemas/presentation';
import { PLAY_SPEEDS, SIGNS } from '@/ui/screens/match/logic';
import { formatCurrency, formatDate, formatMonth, formatSeason } from '@/ui/format';
import { MAX_SEED, parseSeed } from '@/ui/seed';
import { uiStore } from '@/ui/uiStore';
import it_ from '@/i18n/it.json';
import { todoList } from '@/ui/screens/home/todo';

describe('prefs', () => {
  it('falls back to defaults on bad input', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('not json')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"language":"fr","textScale":"huge"}')).toEqual(DEFAULT_PREFS);
    // The speeds of before the 2D match are not there any more.
    expect(parsePrefs('{"matchSpeed":"fast","quality":"ultra","effects":1}')).toEqual(DEFAULT_PREFS);
  });

  it('persists changes', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const store = createPrefsStore(storage);
    store.getState().setPrefs({ language: 'en', textScale: 'large' });
    expect(JSON.parse(data.get(PREFS_STORAGE_KEY) ?? '{}')).toMatchObject({ language: 'en', textScale: 'large' });
    expect(createPrefsStore(storage).getState().language).toBe('en');
  });

  it('speed of the matches: every speed of the match screen can be remembered', () => {
    expect([...MATCH_SPEEDS]).toEqual([...PLAY_SPEEDS]);
    expect(parsePrefs('{"matchSpeed":"chances"}').matchSpeed).toBe('chances');
    expect(parsePrefs('{"matchSpeed":"instant"}').matchSpeed).toBe('1');
  });

  it('sound: on the first time, 60, 70 and 45; volumes stay between 0 and 100', () => {
    const { sound, volumeGeneral, volumeEffects, volumeAmbience } = DEFAULT_PREFS;
    expect([sound, volumeGeneral, volumeEffects, volumeAmbience]).toEqual(['on', 60, 70, 45]);
    expect(parsePrefs('{"volumeGeneral":0,"volumeEffects":101,"volumeAmbience":"9","sound":"loud"}')).toEqual({ ...DEFAULT_PREFS, volumeGeneral: 0 });
    expect([stepVolume(60, 1), stepVolume(98, 1), stepVolume(3, -1)]).toEqual([65, 100, 0]);
  });
});

describe('reduced motion', () => {
  it('follows the system, unless it is chosen here', () => {
    expect([isMotionReduced('system', true), isMotionReduced('system', false)]).toEqual([true, false]);
    expect([isMotionReduced('reduced', false), isMotionReduced('full', true)]).toEqual([true, false]);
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
      ...MATCH_SPEEDS.map((s) => `settings.matchSpeedOption.${s}`),
      ...QUALITIES.map((s) => `settings.qualityOption.${s}`),
      ...EFFECT_LEVELS.map((s) => `settings.effectsOption.${s}`),
      ...MOTIONS.map((s) => `settings.motionOption.${s}`),
      ...MATCH_VIEWS.map((s) => `settings.matchViewOption.${s}`),
      ...SHOT_VIEWS.map((s) => `settings.shotViewOption.${s}`),
      ...SOUND_STATES.flatMap((s) => [`settings.soundOption.${s}`, `liveMatch.sound.${s}`]),
      ...SOUND_NAMES.map((s) => `settings.soundStep.${s}`),
      ...VOLUME_PREFS.map((s) => `settings.${s}`),
      ...['matchSpeed', 'quality', 'effects', 'motion', 'matchView', 'shotView', 'sound'].map((s) => `settings.${s}`),
      ...PLAY_SPEEDS.map((s) => `liveMatch.speedOption.${s}`),
      ...SIGNS.map((s) => `liveMatch.sign.${s}`),
      ...['info', 'news', 'decision'].map((k) => `inbox.kind.${k}`),
      ...['match', 'deadline'].map((k) => `agenda.${k}`),
      ...['move', 'confirm', 'back', 'tabs', 'continue', 'inbox', 'mute'].flatMap((r) =>
        ['label', 'keyboard', 'gamepad'].map((c) => `controls.${r}.${c}`),
      ),
    ];
    expect(keys.filter((k) => !has(k))).toEqual([]);
  });
});

describe('to do now', () => {
  const next = { matchId: 'm', date: '2026-08-23', opponentName: 'X', cost: 20, explicit: false, attend: false, commitment: { kind: 'free' as CommitmentKind, lost: 0 } };
  const options = {
    seasonTicket: { open: true, owned: false, price: 380, season: 2026 },
    hub: { available: true, visitedToday: false, cost: 5, raises: [] },
    joining: { groupId: 'g', groupName: 'G', visits: 1, visitsNeeded: 4, known: false },
    stands: [{ position: 'far', respect: 0, relation: 0, heat: 0, raises: [] }],
    standPosition: 'far',
  };
  const base = { today: '2026-08-20', money: 100, decisions: [], tasks: [], options, next };
  const kinds = (over: Partial<Parameters<typeof todoList>[0]> = {}) => todoList({ ...base, ...over }).map((x) => x.kind);

  it('puts decisions first and leaves out what he cannot pay, has done or is not near', () => {
    expect(kinds({ decisions: [{ id: 'd', titleKey: 'k' }] })).toEqual(['decision', 'match', 'stand', 'hub']);
    expect(kinds({ money: 400 })).toContain('ticket');
    expect(kinds({ next: { ...next, explicit: true } })).toEqual(['stand', 'hub']);
    expect(kinds({ next: { ...next, explicit: true, attend: true, commitment: { kind: 'ask', lost: 0 } } })).toEqual(['leave', 'stand', 'hub']);
    expect(kinds({ today: '2026-07-08' })).toEqual(['stand', 'hub']);
    expect(kinds({ options: { ...options, joining: null }, next: null })).toEqual([]);
  });
});
