import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../../components/FocusButton';
import { Icon } from '../../art/icons';
import styles from '../screens.module.css';
import mstyles from './match.module.css';

/** In place of the commands of the curva when he is not at the stadium: nothing he does here reaches it. */
export function TvPanel({ why, onJolt }: {
  /** Nobody of the curva is there either. */
  why: 'closed' | 'banned' | null;
  onJolt: () => void;
}) {
  const { t } = useTranslation();
  const [thrown, setThrown] = useState(false);
  return (
    <div className={`${styles.panel} ${mstyles.box}`} data-testid="tv-panel">
      <h2>{t('liveMatch.tv.title')}</h2>
      <p className={styles.dim}>{t('liveMatch.tv.note')}</p>
      {why && <p data-testid="curva-closed">{t(`matchday.panel.${why}`)}</p>}
      <div className={mstyles.commandGrid}>
        <FocusButton focusKey="tv-shout" className={mstyles.command} onPress={onJolt}>
          <Icon name="chant" size={18} />
          <span>{t('liveMatch.tv.shout')}</span>
        </FocusButton>
        <FocusButton
          focusKey="tv-remote"
          className={mstyles.command}
          onPress={() => {
            if (!thrown) onJolt();
            setThrown(!thrown);
          }}
        >
          <Icon name="phone" size={18} />
          <span>{t(`liveMatch.tv.${thrown ? 'pick' : 'throw'}`)}</span>
        </FocusButton>
      </div>
    </div>
  );
}
