/**
 * UI-only preferences (not part of the save): language, text size, how the match is shown
 * (speed, quality, effects, animations, pitch or text) and heard. Persisted in localStorage.
 */
import { createStore, useStore } from 'zustand';
import { PRESENTATION } from '@/data/presentation';
import { DEFAULT_LANGUAGE, LANGUAGES, type Language } from '@/i18n';

export const TEXT_SCALES = ['normal', 'large', 'xlarge'] as const;
export type TextScale = (typeof TEXT_SCALES)[number];
/** Speed of the matches: the last one chosen, here or during a match, is the one the next match starts at. */
export const MATCH_SPEEDS = ['1', '2', '4', 'chances'] as const;
export type MatchSpeed = (typeof MATCH_SPEEDS)[number];
/** Quality of the 2D pitch: automatic = lowered by itself when frames are lost. */
export const QUALITIES = ['auto', 'high', 'medium', 'low'] as const;
export type QualityPref = (typeof QUALITIES)[number];
/** Flash, shake and particles. */
export const EFFECT_LEVELS = ['full', 'reduced', 'none'] as const;
export type EffectLevel = (typeof EFFECT_LEVELS)[number];
/** Animations: as the system says, or always one way. */
export const MOTIONS = ['system', 'reduced', 'full'] as const;
export type Motion = (typeof MOTIONS)[number];
/** The match on the pitch with its chronicle, or the chronicle alone. */
export const MATCH_VIEWS = ['pitch', 'text'] as const;
export type MatchView = (typeof MATCH_VIEWS)[number];
/** The shots of our side seen from behind the footballer: all of them, only goals and penalties, none. */
export const SHOT_VIEWS = ['always', 'goals', 'never'] as const;
export type ShotView = (typeof SHOT_VIEWS)[number];
export const SOUND_STATES = ['on', 'off'] as const;
export type SoundState = (typeof SOUND_STATES)[number];

/** Root font size multiplier per scale (base 16px: 14px minimum text stays above the 720p floor). */
export const TEXT_SCALE_FACTOR: Record<TextScale, number> = { normal: 1, large: 1.15, xlarge: 1.3 };

/** Screen the interface is laid out for (sez. 5): on larger ones everything grows with it. */
const BASE_SCREEN = { width: 1280, height: 720, fontSize: 16 } as const;

/**
 * Root font size (px): every size of the interface is in rem, so this scales all of it.
 * Follows the tighter side of the window, by half pixels rounded down: what fits at
 * 1280x720 fits on any larger screen. Never below the base size.
 */
export function rootFontSize(width: number, height: number, textScale: TextScale): number {
  const scale = Math.max(1, Math.min(width / BASE_SCREEN.width, height / BASE_SCREEN.height));
  return (Math.floor(BASE_SCREEN.fontSize * scale * 2) / 2) * TEXT_SCALE_FACTOR[textScale];
}

/** Preferences picked among a few options. */
export interface ChoicePrefs {
  language: Language;
  textScale: TextScale;
  matchSpeed: MatchSpeed;
  quality: QualityPref;
  effects: EffectLevel;
  motion: Motion;
  matchView: MatchView;
  shotView: ShotView;
  sound: SoundState;
}

/** Volumes, 0-100. */
export const VOLUME_PREFS = ['volumeGeneral', 'volumeEffects', 'volumeAmbience'] as const;
export type VolumePref = (typeof VOLUME_PREFS)[number];

export interface Prefs extends ChoicePrefs, Record<VolumePref, number> {}

const { volumes: firstVolumes, volumeStep } = PRESENTATION.audio;

export const DEFAULT_PREFS: Prefs = {
  language: DEFAULT_LANGUAGE,
  textScale: 'normal',
  matchSpeed: '1',
  quality: 'auto',
  effects: 'full',
  motion: 'system',
  matchView: 'pitch',
  shotView: 'always',
  sound: 'on',
  volumeGeneral: firstVolumes.general,
  volumeEffects: firstVolumes.effects,
  volumeAmbience: firstVolumes.ambience,
};

/** A volume one press up or down, within its limits. */
export const stepVolume = (volume: number, direction: 1 | -1): number =>
  Math.max(0, Math.min(100, volume + direction * volumeStep));

/** Whether the animations are to be reduced, given what the system asks for. */
export const isMotionReduced = (motion: Motion, system: boolean): boolean => (motion === 'system' ? system : motion === 'reduced');

export const PREFS_STORAGE_KEY = 'ultras.prefs';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

const volumeOf = (value: unknown, fallback: number): number =>
  typeof value === 'number' && value >= 0 && value <= 100 ? Math.round(value) : fallback;

export function parsePrefs(raw: string | null): Prefs {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>;
  } catch {
    // corrupted value: use defaults
  }
  return {
    language: pick(data.language, LANGUAGES, DEFAULT_PREFS.language),
    textScale: pick(data.textScale, TEXT_SCALES, DEFAULT_PREFS.textScale),
    matchSpeed: pick(data.matchSpeed, MATCH_SPEEDS, DEFAULT_PREFS.matchSpeed),
    quality: pick(data.quality, QUALITIES, DEFAULT_PREFS.quality),
    effects: pick(data.effects, EFFECT_LEVELS, DEFAULT_PREFS.effects),
    motion: pick(data.motion, MOTIONS, DEFAULT_PREFS.motion),
    matchView: pick(data.matchView, MATCH_VIEWS, DEFAULT_PREFS.matchView),
    shotView: pick(data.shotView, SHOT_VIEWS, DEFAULT_PREFS.shotView),
    sound: pick(data.sound, SOUND_STATES, DEFAULT_PREFS.sound),
    volumeGeneral: volumeOf(data.volumeGeneral, DEFAULT_PREFS.volumeGeneral),
    volumeEffects: volumeOf(data.volumeEffects, DEFAULT_PREFS.volumeEffects),
    volumeAmbience: volumeOf(data.volumeAmbience, DEFAULT_PREFS.volumeAmbience),
  };
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadPrefs(storage: StorageLike | null = defaultStorage()): Prefs {
  return parsePrefs(storage ? storage.getItem(PREFS_STORAGE_KEY) : null);
}

export interface PrefsState extends Prefs {
  setPrefs(patch: Partial<Prefs>): void;
}

export function createPrefsStore(storage: StorageLike | null = defaultStorage()) {
  return createStore<PrefsState>()((set, get) => ({
    ...loadPrefs(storage),
    setPrefs(patch) {
      set(patch);
      const { setPrefs: _set, ...prefs } = get();
      try {
        storage?.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
      } catch {
        // storage full or blocked: preferences last for this session only
      }
    },
  }));
}

export const prefsStore = createPrefsStore();

export function usePrefs<T>(selector: (state: PrefsState) => T): T {
  return useStore(prefsStore, selector);
}
