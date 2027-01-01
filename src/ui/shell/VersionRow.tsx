import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../components/FocusButton';
import { formatLongTimestamp } from '../format';
import { useLanguage } from '../screens/shared';
import { useGameStore } from '../store/gameStore';
import { BUILD_TIME, canLookForUpdates, lookForUpdate, useUpdateStatus } from '../update';
import { useSaveAndUpdate } from './UpdateBar';
import styles from '../screens/screens.module.css';

/** During a game, in the Saves screen: which version this is, and whether there is a newer one. */
export function VersionRow() {
  const { t } = useTranslation();
  const language = useLanguage();
  const busy = useGameStore((s) => s.busy);
  const status = useUpdateStatus();
  const update = useSaveAndUpdate();
  const [looked, setLooked] = useState<'no' | 'looking' | 'latest' | 'failed'>('no');
  const look = async () => {
    setLooked('looking');
    setLooked((await lookForUpdate()) ? 'latest' : 'failed');
  };
  const text =
    status === 'ready' ? 'update.ready' : status === 'loading' ? 'update.loading' : looked === 'no' ? null : `update.${looked}`;
  return (
    <div className={styles.row} data-testid="version-row">
      <div>
        <div className={styles.dim}>{t('update.built', { date: formatLongTimestamp(BUILD_TIME, language) })}</div>
        <div role="status">{text && t(text)}</div>
      </div>
      {status === 'ready' ? (
        <FocusButton focusKey="update-now" variant="primary" disabled={busy} onPress={() => void update()}>
          {t('update.now')}
        </FocusButton>
      ) : (
        canLookForUpdates() && (
          <FocusButton focusKey="update-look" disabled={status === 'loading' || looked === 'looking'} onPress={() => void look()}>
            {t('update.look')}
          </FocusButton>
        )
      )}
    </div>
  );
}
