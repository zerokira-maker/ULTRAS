import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { SaveSlotMeta } from '@/save/db';
import { isOldSave } from '@/save/version';
import { gameStore, useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { formatDate, formatLongTimestamp, formatSeason } from '../format';
import { UpdateCover } from '../shell/UpdateBar';
import { BUILD_TIME, takeResumeSlot } from '../update';
import { useLanguage } from './shared';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { NewGameForm } from './career/NewGameForm';
import { SavesScreen } from './SavesScreen';
import { SettingsScreen } from './SettingsScreen';
import styles from './screens.module.css';
import { StadiumHero } from '../art/StadiumHero';

function BackButton() {
  const { t } = useTranslation();
  return (
    <div className={styles.screen}>
      <FocusButton focusKey="start-back" onPress={() => uiStore.getState().setStartView('menu')}>
        {t('common.back')}
      </FocusButton>
    </div>
  );
}

/** Main choices. With a save that can be opened the first one resumes the most recent. */
function Menu() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const [slots, setSlots] = useState<SaveSlotMeta[]>([]);
  // Newest first, autosave included.
  const latest = slots.find((s) => !isOldSave(s));
  const resumeId = latest?.id;

  useEffect(() => {
    let active = true;
    void actions.listSaves().then((list) => active && setSlots(list));
    return () => {
      active = false;
    };
  }, [actions]);

  // The list arrives after the menu took the focus: move it to the new first choice.
  useEffect(() => {
    if (resumeId) void setFocus('start-resume');
  }, [resumeId]);

  const resume = async (slotId: string) => {
    await actions.load(slotId);
    // On failure there is no game: stay here, the error banner says why.
    if (gameStore.getState().snapshot) uiStore.getState().setScreen('home');
  };

  // After an update asked for during a game: straight back to it.
  useEffect(() => {
    const slot = takeResumeSlot();
    if (slot !== null) void resume(slot);
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`${styles.center} ${styles.hero}`}>
      <StadiumHero className={styles.heroArt} />
      <h1>{t('app.title')}</h1>
      <p className={styles.dim}>{t('start.subtitle')}</p>
      {!latest && slots.length > 0 && (
        <p className={styles.notice} role="status" data-testid="old-saves">
          {t('start.oldSaves')}
        </p>
      )}
      <div className={styles.menu}>
        {latest && (
          <FocusButton focusKey="start-resume" variant="primary" disabled={busy} onPress={() => void resume(latest.id)}>
            <span className={styles.menuStack}>
              {t('start.resume')}
              <span className={styles.menuMeta}>
                {t('saves.meta', { date: formatDate(latest.gameDate, language, false), season: formatSeason(latest.season) })}
              </span>
            </span>
          </FocusButton>
        )}
        <FocusButton
          focusKey="start-new"
          variant={latest ? 'default' : 'primary'}
          onPress={() => uiStore.getState().setStartView('new')}
        >
          {t('app.newGame')}
        </FocusButton>
        <FocusButton focusKey="start-load" onPress={() => uiStore.getState().setStartView('load')}>
          {t('start.load')}
        </FocusButton>
        <FocusButton focusKey="start-settings" onPress={() => uiStore.getState().setStartView('settings')}>
          {t('start.settings')}
        </FocusButton>
      </div>
      <p className={styles.buildTime} data-testid="build-time">
        {t('update.built', { date: formatLongTimestamp(BUILD_TIME, language) })}
      </p>
      <UpdateCover />
    </div>
  );
}

/** Screen shown before a game exists: resume, new game, load, settings. */
export function StartScreen() {
  const view = useUiStore((s) => s.startView);

  return (
    <FocusRegion focusKey="start" autoFocus className={styles.startView} key={view}>
      {view === 'menu' && <Menu />}
      {view === 'new' && <NewGameForm />}
      {view === 'load' && (
        <>
          <BackButton />
          <SavesScreen />
        </>
      )}
      {view === 'settings' && (
        <>
          <BackButton />
          <SettingsScreen />
        </>
      )}
    </FocusRegion>
  );
}
