import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PRESENTATION } from '@/data/presentation';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { useGameActions, useGameStore } from '../store/gameStore';
import { reloadGame, useUpdateStatus } from '../update';
import styles from '../screens/screens.module.css';

/** Saves the game, loads the new version and opens the game again. */
export function useSaveAndUpdate(): () => Promise<void> {
  const actions = useGameActions();
  return async () => {
    const slot = await actions.autosave();
    // Not saved: stay in the game, the error banner says why.
    if (slot) reloadGame(slot.id);
  };
}

/** A new version during a game: nothing is loaded again until the button is pressed. */
export function UpdateBar({ onHide }: { onHide: () => void }) {
  const { t } = useTranslation();
  const busy = useGameStore((s) => s.busy);
  const update = useSaveAndUpdate();
  return (
    <FocusRegion focusKey="update">
      <div className={styles.matchdayBar} role="status" data-testid="update-bar">
        <div>
          <strong>{t('update.ready')}</strong>
          <div className={styles.dim}>{t('update.readyHint')}</div>
        </div>
        <div className={styles.actions}>
          <FocusButton focusKey="update-now" variant="primary" disabled={busy} onPress={() => void update()}>
            {t('update.now')}
          </FocusButton>
          <FocusButton focusKey="update-hide" onPress={onHide}>
            {t('common.dismiss')}
          </FocusButton>
        </div>
      </div>
    </FocusRegion>
  );
}

/** In the start menu there is nothing to lose: wait for the new version, not for ever, and load it. */
export function UpdateCover() {
  const { t } = useTranslation();
  const status = useUpdateStatus();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (status === 'ready') reloadGame();
    if (status !== 'loading') return;
    const id = window.setTimeout(() => setWaited(true), PRESENTATION.interface.update.menuWaitSeconds * 1000);
    return () => window.clearTimeout(id);
  }, [status]);
  if (status === 'none' || (status === 'loading' && waited)) return null;
  return (
    <div className={styles.updateCover} role="status" data-testid="update-cover">
      <strong>{t('update.loading')}</strong>
    </div>
  );
}
