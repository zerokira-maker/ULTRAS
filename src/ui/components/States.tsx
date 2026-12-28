/** What a screen says when it has nothing to show yet, or could not get it. */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PRESENTATION } from '@/data/presentation';
import { FocusButton } from './FocusButton';
import styles from './ui.module.css';

/** True once `active` has lasted: most answers come before anything could be read. */
export function useLate(active: boolean): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!active) return;
    const id = window.setTimeout(() => setLate(true), PRESENTATION.interface.loadingDelayMs);
    return () => window.clearTimeout(id);
  }, [active]);
  return late;
}

/** Said only when it takes a while. */
export function Loading({ textKey = 'app.loading' }: { textKey?: string }) {
  const { t } = useTranslation();
  const late = useLate(true);
  return (
    <p className={styles.loading} aria-busy="true" data-testid="loading">
      {late ? t(textKey) : '\u00a0'}
    </p>
  );
}

/** What went wrong, that the game is safe, and the way to try again. */
export function Failure({ errorKey, onRetry }: { errorKey: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.failure} role="alert" data-testid="failure">
      <div>
        <strong>{t(errorKey)}</strong>
        <p>{t('states.failure')}</p>
      </div>
      {onRetry && <FocusButton onPress={onRetry}>{t('error.retry')}</FocusButton>}
    </div>
  );
}
