/**
 * UI-only preferences (not part of the save): language, text size, match speed.
 * Persisted in localStorage. `matchSpeed` is stored now and used by the match
 * view in M4a.
 */
import { createStore, useStore } from 'zustand';
import { DEFAULT_LANGUAGE, LANGUAGES, type Language } from '@/i18n';

export const TEXT_SCALES = ['normal', 'large', 'xlarge'] as const;
export type TextScale = (typeof TEXT_SCALES)[number];
export const MATCH_SPEEDS = ['slow', 'normal', 'fast'] as const;
export type MatchSpeed = (typeof MATCH_SPEEDS)[number];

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

export interface Prefs {
  language: Language;
  textScale: TextScale;
  matchSpeed: MatchSpeed;
}

export const DEFAULT_PREFS: Prefs = { language: DEFAULT_LANGUAGE, textScale: 'normal', matchSpeed: 'normal' };

export const PREFS_STORAGE_KEY = 'ultras.prefs';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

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
      const { language, textScale, matchSpeed } = get();
      try {
        storage?.setItem(PREFS_STORAGE_KEY, JSON.stringify({ language, textScale, matchSpeed }));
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
