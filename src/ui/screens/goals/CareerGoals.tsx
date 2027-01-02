/** Goals in the Career screen: followed, proposed, over. Giving one up asks first. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GoalView } from '@/sim/goals/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { useSimQuery } from '../../sim/useSimQuery';
import { FactWord } from '../../guide/Words';
import { QueryView } from '../football/common';
import { useKeptFocus } from '../curva/useKeptFocus';
import styles from '../screens.module.css';
import gstyles from './goals.module.css';
import { ClosedGoals, GoalCard } from './GoalCard';
import { AcceptGoal } from './HomeGoals';

export function CareerGoals() {
  const { t } = useTranslation();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const q = useSimQuery((c) => c.getGoals(), [snapshot]);
  const [dropping, setDropping] = useState<GoalView | null>(null);
  const v = q.data;
  const full = v !== null && v.active.length >= v.maxActive;
  // The button just pressed goes away with its goal. With no room left the other proposals are switched off.
  const kept = useKeptFocus(v, [...(full ? [] : (v?.offered ?? [])).map((g) => `goal-accept-${g.id}`), ...(v?.active ?? []).map((g) => `goal-drop-${g.id}`), 'content']);
  const name = (g: GoalView): string => t(g.nameKey, g.params);
  return (
    <section {...kept} className={styles.panel} data-testid="career-goals">
      <h2><FactWord topic="word.career.goals" label={t('goalsUi.title')} /></h2>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={v !== null} retry={q.retry}>
        {v && (
          <div className={styles.grid}>
            <section>
              <h3>
                <FactWord
                  topic={v.first ? 'word.career.goalsFirst' : 'word.career.goalsActive'}
                  label={t(v.first ? 'goalsUi.firstSteps' : 'goalsUi.active')}
                />
              </h3>
              {v.first && (
                <>
                  <p className={styles.dim}>{t('goalsUi.step', { step: v.first.step, steps: v.first.steps })}</p>
                  <ul className={gstyles.goals}>
                    <GoalCard goal={v.first} />
                  </ul>
                </>
              )}
              {!v.first && v.active.length === 0 && <p className={styles.dim}>{t('goalsUi.noneActive', { count: v.maxActive })}</p>}
              <ul className={gstyles.goals}>
                {v.active.map((g) => (
                  <GoalCard key={g.id} goal={g}>
                    <FocusButton
                      variant="danger"
                      focusKey={`goal-drop-${g.id}`}
                      disabled={busy}
                      aria-label={t('goalsUi.dropThis', { goal: name(g) })}
                      onPress={() => setDropping(g)}
                    >
                      {t('goalsUi.drop')}
                    </FocusButton>
                  </GoalCard>
                ))}
              </ul>
            </section>
            {!v.first && (
              <section>
                <h3><FactWord topic="word.career.goalsOffered" label={t('goalsUi.offered')} /></h3>
                {v.offered.length === 0 && <p className={styles.dim}>{t('goalsUi.none')}</p>}
                {full && v.offered.length > 0 && <p className={styles.dim}>{t('goalsUi.full', { count: v.maxActive })}</p>}
                <ul className={gstyles.goals}>
                  {v.offered.map((g) => (
                    <GoalCard key={g.id} goal={g}>
                      <AcceptGoal goal={g} full={full} />
                    </GoalCard>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h3><FactWord topic="word.career.goalsClosed" label={t('goalsUi.closed')} /></h3>
              <ClosedGoals list={v.history} />
            </section>
          </div>
        )}
      </QueryView>
      {dropping && (
        <ConfirmDialog
          title={t('goalsUi.drop')}
          body={t(dropping.paused ? 'goalsUi.dropFree' : 'goalsUi.dropAsk', { goal: name(dropping) })}
          onConfirm={() => {
            setDropping(null);
            void actions.dispatch({ type: 'dropGoal', id: dropping.id });
          }}
          onCancel={() => setDropping(null)}
        />
      )}
    </section>
  );
}
