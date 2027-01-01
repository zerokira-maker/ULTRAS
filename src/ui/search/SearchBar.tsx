/**
 * Search bar of the top bar. The names are asked for when it is first used, and again when the day
 * changes: typing never goes through the simulation.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getCurrentFocusKey, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { SearchIndexView } from '@/sim/searchIndex';
import { FocusButton } from '../components/FocusButton';
import { FocusInput } from '../components/FocusInput';
import { FocusRegion } from '../components/FocusRegion';
import { useBackHandler } from '../input/back';
import { useSimQuery } from '../sim/useSimQuery';
import { SCREENS, uiStore } from '../uiStore';
import { buildEntries, search, type SearchGroup, type SearchTarget } from './logic';
import uiStyles from '../components/ui.module.css';
import styles from './search.module.css';

export const SEARCH_KEY = 'search';

export function openTarget(target: SearchTarget): void {
  const ui = uiStore.getState();
  switch (target.kind) {
    case 'club':
      return ui.openClub(target.clubId);
    case 'group':
      return target.ours ? ui.openGroup(target.id) : ui.openClub(target.clubId, { kind: 'group', id: target.id });
    case 'footballer':
      return ui.openClub(target.clubId, { kind: 'footballer', id: target.id });
    case 'member':
      return ui.openMember(target.id, target.groupId);
    case 'screen':
      return ui.setScreen(target.screen);
  }
}

/** Back closes the list first. */
function Results({ groups, onBack, onPick }: { groups: SearchGroup[]; onBack: () => void; onPick: (target: SearchTarget) => void }) {
  const { t } = useTranslation();
  useBackHandler(onBack);
  return (
    <FocusRegion focusKey="search-results" className={styles.results ?? ''} role="group" aria-label={t('searchUi.results')}>
      {groups.length === 0 && <p>{t('searchUi.none')}</p>}
      {groups.map((g) => (
        <section key={g.kind} aria-label={t(`searchUi.kind.${g.kind}`)} data-testid={`search-${g.kind}`}>
          <h2>{t(`searchUi.kind.${g.kind}`)}</h2>
          {g.entries.map((e) => (
            <FocusButton key={e.key} focusKey={`search-${e.key}`} variant="nav" className={styles.result ?? ''} onPress={() => onPick(e.target)}>
              <span className={styles.name}>{e.name}</span>
              {e.detail && <span className={styles.detail}>{e.detail}</span>}
            </FocusButton>
          ))}
        </section>
      ))}
    </FocusRegion>
  );
}

const NO_NAMES: SearchIndexView = { clubs: [], groups: [], footballers: [], members: [] };

/** `date`: the day of the game, the names are of that day. */
export function SearchBar({ date }: { date: string }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [used, setUsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const asked = used ? date : '';
  const { data } = useSimQuery<SearchIndexView>((c) => (asked ? c.getSearchIndex() : Promise.resolve(NO_NAMES)), [asked]);
  const entries = useMemo(() => buildEntries(data ?? NO_NAMES, SCREENS.map((screen) => ({ screen, name: t(`nav.${screen}`) }))), [data, t]);
  // The letters come first, the list right after.
  const query = useDeferredValue(text);
  const groups = useMemo(() => search(entries, query), [entries, query]);
  const shown = open && text.trim() !== '';

  useEffect(() => {
    if (!shown) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [shown]);

  const close = () => {
    setOpen(false);
    void setFocus(SEARCH_KEY);
  };
  const pick = (target: SearchTarget) => {
    setOpen(false);
    setText('');
    openTarget(target);
    void setFocus('content');
  };

  const onInputKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const first = search(entries, text)[0]?.entries[0];
      if (!shown || !first) return;
      e.preventDefault();
      e.stopPropagation();
      pick(first.target);
    } else if (e.key === 'Escape' && shown) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && text !== '') {
      // Inside a word the arrows move the cursor, not the focus.
      e.stopPropagation();
    }
  };
  /** A letter typed on a result goes on with the name: no shortcut of the game. */
  const onResultKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key.length !== 1 || e.key === ' ') return;
    e.preventDefault();
    e.stopPropagation();
    setText((s) => s + e.key);
    void setFocus(SEARCH_KEY);
  };

  return (
    <div
      ref={box}
      role="search"
      className={styles.search}
      onKeyDown={onResultKey}
      onFocus={() => setUsed(true)}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <FocusInput
        type="text"
        focusKey={SEARCH_KEY}
        data-testid="search-input"
        aria-label={t('searchUi.label')}
        aria-expanded={shown}
        placeholder={t('searchUi.label')}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        maxLength={40}
        value={text}
        onFocus={() => {
          setOpen(true);
          // A click gives it only the focus of the browser: the arrows would start from somewhere else.
          if (getCurrentFocusKey() !== SEARCH_KEY) void setFocus(SEARCH_KEY);
        }}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onKeyDown={onInputKey}
      />
      {shown && data && <Results groups={groups} onBack={close} onPick={pick} />}
      <div className={uiStyles.srOnly} aria-live="polite">
        {shown && data && t('searchUi.found', { count: groups.reduce((n, g) => n + g.entries.length, 0) })}
      </div>
    </div>
  );
}
