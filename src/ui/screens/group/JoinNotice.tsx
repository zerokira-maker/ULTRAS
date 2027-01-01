import { useTranslation } from 'react-i18next';
import { FocusButton } from '../../components/FocusButton';
import { formatCurrency } from '../../format';
import { FactWord } from '../../guide/Words';
import { useSimQuery } from '../../sim/useSimQuery';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useLanguage } from '../shared';
import styles from '../screens.module.css';

/**
 * For who is in no group yet: he is only looking at this one, and how to get in. `group`: the one on the screen,
 * the one he frequents when left out. Nothing for a member.
 */
export function JoinNotice({ group }: { group?: { id: string; name: string } }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getCareerOptions(), [snapshot]);
  // His group has just ended: he starts again from the Group screen (RestartPanel).
  const restart = useSimQuery((c) => c.getRestart(), [snapshot]);
  if (!q.data?.joining || restart.data) return null;
  const { joining, hub } = q.data;
  const other = group !== undefined && group.id !== joining.groupId;
  const state = other ? 'other' : joining.known ? 'known' : !hub.available ? 'noHub' : hub.visitedToday ? 'today' : 'visit';
  return (
    <section className={`${styles.panel} ${styles.callout}`} aria-labelledby="join-title" data-testid="join-notice">
      <h2 id="join-title">
        <FactWord topic="word.group.join" label={t('joinUi.title', { group: other ? group.name : joining.groupName })} />
      </h2>
      <p>{t(`joinUi.${state}`, { group: joining.groupName, visits: joining.visits, needed: joining.visitsNeeded })}</p>
      <div className={styles.actions}>
        {state === 'known' ? (
          <FocusButton variant="primary" focusKey="join" onPress={() => uiStore.getState().setScreen('career')}>
            {t('joinUi.openCareer')}
          </FocusButton>
        ) : (
          <FocusButton
            variant="primary"
            focusKey="join"
            aria-disabled={state === 'today' || state === 'noHub' || undefined}
            onPress={() => {
              if (busy || state === 'today' || state === 'noHub') return;
              void actions.dispatch(other ? { type: 'switchGroup', groupId: group.id } : { type: 'visitHub' });
            }}
          >
            {other ? t('joinUi.switch') : t('joinUi.button', { cost: formatCurrency(hub.cost, language) })}
          </FocusButton>
        )}
      </div>
    </section>
  );
}
