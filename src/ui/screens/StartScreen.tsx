import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gameStore, useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { FocusButton } from '../components/FocusButton';
import { FocusInput } from '../components/FocusInput';
import { FocusRegion } from '../components/FocusRegion';
import { parseSeed, randomSeed } from '../seed';
import { ClubPicker } from './football/ClubPicker';
import { SavesScreen } from './SavesScreen';
import { SettingsScreen } from './SettingsScreen';
import styles from './screens.module.css';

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

function NewGameForm() {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const [seedText, setSeedText] = useState(() => String(randomSeed()));
  const [clubId, setClubId] = useState<string | null>(null);
  const seed = parseSeed(seedText);

  const begin = async () => {
    if (seed === null || clubId === null) return;
    await actions.newGame(seed, { followedClubId: clubId });
    if (gameStore.getState().snapshot) {
      uiStore.getState().setScreen('home');
      uiStore.getState().setStartView('menu');
    }
  };

  return (
    <div className={`${styles.center} ${styles.newGame}`}>
      <h1>{t('start.newGameTitle')}</h1>
      <div className={styles.formRow}>
        <label htmlFor="seed-input">{t('start.seed')}</label>
        <FocusInput
          id="seed-input"
          focusKey="seed-input"
          inputMode="numeric"
          value={seedText}
          aria-invalid={seed === null}
          aria-describedby="seed-hint"
          onChange={(e) => setSeedText(e.target.value)}
        />
        <p id="seed-hint" className={styles.dim}>
          {seed === null ? t('start.seedInvalid') : t('start.seedHint')}
        </p>
        <p className={styles.dim}>{t('start.seedPadHint')}</p>
        <FocusButton focusKey="seed-random" onPress={() => setSeedText(String(randomSeed()))}>
          {t('start.randomSeed')}
        </FocusButton>
      </div>
      <ClubPicker selectedId={clubId} onSelect={(c) => setClubId(c.id)}>
        <div className={styles.actions}>
          <FocusButton focusKey="start-back" onPress={() => uiStore.getState().setStartView('menu')}>
            {t('common.back')}
          </FocusButton>
          <FocusButton
            focusKey="start-begin"
            variant="primary"
            disabled={seed === null || clubId === null || busy}
            onPress={() => void begin()}
          >
            {t('start.begin')}
          </FocusButton>
        </div>
      </ClubPicker>
    </div>
  );
}

/** Screen shown before a game exists: new game, load, settings. */
export function StartScreen() {
  const { t } = useTranslation();
  const view = useUiStore((s) => s.startView);

  return (
    <FocusRegion focusKey="start" autoFocus className={styles.startView} key={view}>
      {view === 'menu' && (
        <div className={styles.center}>
          <h1>{t('app.title')}</h1>
          <p className={styles.dim}>{t('start.subtitle')}</p>
          <div className={styles.menu}>
            <FocusButton focusKey="start-new" variant="primary" onPress={() => uiStore.getState().setStartView('new')}>
              {t('app.newGame')}
            </FocusButton>
            <FocusButton focusKey="start-load" onPress={() => uiStore.getState().setStartView('load')}>
              {t('start.load')}
            </FocusButton>
            <FocusButton focusKey="start-settings" onPress={() => uiStore.getState().setStartView('settings')}>
              {t('start.settings')}
            </FocusButton>
          </div>
        </div>
      )}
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
