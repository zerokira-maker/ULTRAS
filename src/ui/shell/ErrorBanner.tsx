import { useTranslation } from 'react-i18next';
import { useGameActions, useGameStore } from '../store/gameStore';
import { FocusButton } from '../components/FocusButton';
import styles from '../screens/screens.module.css';

export function ErrorBanner() {
  const { t } = useTranslation();
  const errorKey = useGameStore((s) => s.errorKey);
  const actions = useGameActions();
  if (!errorKey) return null;
  return (
    <div className={styles.error} role="alert">
      <span>{t(errorKey)}</span>
      <FocusButton onPress={() => actions.clearError()}>{t('common.dismiss')}</FocusButton>
    </div>
  );
}

/** Non-blocking warning shown when the worker autosave failed. */
export function AutosaveWarning() {
  const { t } = useTranslation();
  const failed = useGameStore((s) => s.autosaveFailed);
  const actions = useGameActions();
  if (!failed) return null;
  return (
    <div className={styles.error} role="status">
      <span>{t('warning.autosaveFailed')}</span>
      <FocusButton onPress={() => actions.dismissAutosaveWarning()}>{t('common.dismiss')}</FocusButton>
    </div>
  );
}
