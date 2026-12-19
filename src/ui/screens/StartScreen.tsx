import { useTranslation } from 'react-i18next';
import { uiStore, useUiStore } from '../uiStore';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { NewGameForm } from './career/NewGameForm';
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
