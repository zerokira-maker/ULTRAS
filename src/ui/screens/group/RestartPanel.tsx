import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { FocusInput } from '../../components/FocusInput';
import { formatDate } from '../../format';
import { useSimQuery } from '../../sim/useSimQuery';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';

/** After the end of his group: join another one or found his own. Nothing for everybody else. */
export function RestartPanel() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot);
  const { data: v } = useSimQuery((c) => c.getRestart(), [snapshot]);
  const [name, setName] = useState('');
  const [asking, setAsking] = useState(false);
  // A refused name leaves everything here, and the button on again.
  const kept = useKeptFocus(v, ['restart-found', 'content']);
  if (!v) return null;
  const clean = name.trim().replace(/\s+/g, ' ');
  return (
    <section {...kept} className={`${styles.panel} ${styles.callout}`} aria-labelledby="restart-title" data-testid="restart">
      <h2 id="restart-title">{t('restartUi.title', { group: v.groupName })}</h2>
      <p>{t('restartUi.intro', { date: formatDate(v.on, language, false) })}</p>
      <h3>{t('restartUi.joinTitle')}</h3>
      {v.groups.length === 0 ? (
        <p className={styles.dim}>{t('restartUi.none')}</p>
      ) : (
        <>
          <p>{t('restartUi.joinAbout')}</p>
          <ul className={styles.list}>
            {v.groups.map((g) => (
              <li key={g.id} className={cstyles.item}>
                <strong>{g.name}</strong>
                <span className={cstyles.sub}>{t('restartUi.joinFacts', { leader: g.leader ?? '—', size: g.size, respect: g.respect })}</span>
                <div className={styles.actions}>
                  <FocusButton
                    focusKey={`restart-join-${g.id}`}
                    aria-label={`${t('restartUi.join')}: ${g.name}`}
                    disabled={busy || g.expelled}
                    onPress={() => void actions.dispatch({ type: 'joinAfterEnd', groupId: g.id })}
                  >
                    {t('restartUi.join')}
                  </FocusButton>
                  {g.expelled && <span className={styles.dim}>{t('error.banners.expelled')}</span>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>{t('restartUi.foundTitle')}</h3>
      <p>{t('restartUi.foundAbout', { count: v.followers })}</p>
      <div className={styles.actions}>
        <label htmlFor="restart-name">{t('restartUi.name')}</label>
        <FocusInput
          id="restart-name"
          focusKey="restart-name"
          autoComplete="off"
          maxLength={v.nameLength.max}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <FocusButton
          focusKey="restart-found"
          variant="primary"
          disabled={busy || clean.length < v.nameLength.min}
          onPress={() => setAsking(true)}
        >
          {t('restartUi.found')}
        </FocusButton>
      </div>
      {asking && (
        <ConfirmDialog
          title={t('restartUi.confirmTitle', { name: clean })}
          body={t('restartUi.confirmBody', { name: clean })}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            void actions.dispatch({ type: 'foundAfterEnd', name: clean });
          }}
        />
      )}
    </section>
  );
}

/** In place of an error, on the screens about the group of who has none. `here`: the choice is on this screen. */
export function NoGroup({ here = false }: { here?: boolean }) {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const { data: v } = useSimQuery((c) => c.getRestart(), [snapshot]);
  if (v && here) return null;
  return (
    <div className={styles.panel} data-testid="no-group">
      <p>{t(v ? 'noGroupUi.choose' : 'noGroupUi.text')}</p>
      {v && (
        <div className={styles.actions}>
          <FocusButton focusKey="no-group-open" onPress={() => uiStore.getState().setScreen('group')}>
            {t('restartUi.open')}
          </FocusButton>
        </div>
      )}
    </div>
  );
}
