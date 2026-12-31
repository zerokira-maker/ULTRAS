/** Goals on the Home screen: the first step, the goals he follows (also out of the group), the proposals. */
import { useTranslation } from 'react-i18next';
import type { GoalView } from '@/sim/goals/views';
import { FocusButton } from '../../components/FocusButton';
import { Failure, Loading } from '../../components/States';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useSimQuery } from '../../sim/useSimQuery';
import { FactWord } from '../../guide/Words';
import { useKeptFocus } from '../curva/useKeptFocus';
import styles from '../screens.module.css';
import gstyles from './goals.module.css';
import { GoalCard } from './GoalCard';

const acceptKey = (goal: { id: string }) => `goal-accept-${goal.id}`;

/** The button that follows a proposal: the same in Home and in the Career screen. */
export function AcceptGoal({ goal, full }: { goal: GoalView; full: boolean }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  return (
    <FocusButton
      variant="primary"
      focusKey={acceptKey(goal)}
      disabled={busy || full}
      aria-label={t('goalsUi.acceptThis', { goal: t(goal.nameKey, goal.params) })}
      onPress={() => void actions.dispatch({ type: 'acceptGoal', id: goal.id })}
    >
      {t('goalsUi.accept')}
    </FocusButton>
  );
}

export function HomeGoals() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getGoals(), [snapshot]);
  const v = q.data;
  // The button just pressed goes away with its proposal.
  const kept = useKeptFocus(v, [...(v?.offered ?? []).map(acceptKey), 'goals-career']);
  const full = v !== null && v.active.length >= v.maxActive;
  const decide = v?.group && v.group.options.length > 0 && (v.group.part === 'leader' || (v.group.part === 'voter' && !v.group.ballot));
  return (
    <section {...kept} className={styles.panel} data-testid="home-goals">
      <h2><FactWord topic="word.career.goals" label={t('goalsUi.title')} /></h2>
      {!v ? (
        q.errorKey ? <Failure errorKey={q.errorKey} onRetry={q.retry} /> : <Loading />
      ) : (
        <>
          {v.first && (
            <>
              <p className={styles.dim}>{t('goalsUi.step', { step: v.first.step, steps: v.first.steps })}</p>
              <ul className={gstyles.goals}>
                <GoalCard goal={v.first} />
              </ul>
            </>
          )}
          {v.active.length > 0 && (
            <ul className={gstyles.goals} data-testid="active-goals">
              {v.active.map((g) => (
                <GoalCard key={g.id} goal={g} brief />
              ))}
            </ul>
          )}
          {!full && v.offered.length > 0 && (
            <>
              <h3><FactWord topic="word.career.goalsOffered" label={t('goalsUi.offered')} /></h3>
              <ul className={gstyles.goals} data-testid="offered-goals">
                {v.offered.map((g) => (
                  <GoalCard key={g.id} goal={g}>
                    <AcceptGoal goal={g} full={full} />
                  </GoalCard>
                ))}
              </ul>
            </>
          )}
          {!v.first && v.active.length === 0 && v.offered.length === 0 && <p className={styles.dim}>{t('goalsUi.none')}</p>}
        </>
      )}
      <div className={styles.actions}>
        <FocusButton focusKey="goals-career" onPress={() => uiStore.getState().setScreen('career')}>
          {t('goalsUi.all')}
        </FocusButton>
        {decide && (
          <FocusButton variant="primary" focusKey="goals-group" onPress={() => uiStore.getState().setScreen('group')}>
            {t(v.group!.part === 'leader' ? 'goalsUi.group.toChoose' : 'goalsUi.group.toVote')}
          </FocusButton>
        )}
      </div>
    </section>
  );
}
