/** Goals of the season in the Group screen: chosen by the leader, voted by the board, told to the others. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../../components/FocusButton';
import { Failure, Loading } from '../../components/States';
import { formatShortDate } from '../../format';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { useSimQuery } from '../../sim/useSimQuery';
import { FactWord } from '../../guide/Words';
import { useLanguage } from '../shared';
import { useKeptFocus } from '../curva/useKeptFocus';
import styles from '../screens.module.css';
import gstyles from './goals.module.css';
import { ClosedGoals, GoalCard } from './GoalCard';
import { togglePick } from './logic';

export function GroupGoalsPanel() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const q = useSimQuery((c) => c.getGoals(), [snapshot]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const kept = useKeptFocus(q.data, ['content']);
  if (!q.data) return <div className={styles.panel}>{q.errorKey ? <Failure errorKey={q.errorKey} onRetry={q.retry} /> : <Loading />}</div>;
  const { group } = q.data;
  if (!group) return null;
  const decides = group.part === 'leader' || group.part === 'voter';
  const chosen = (picked ?? group.ballot ?? []).filter((id) => group.options.some((o) => o.id === id));
  const date = formatShortDate(group.decideOn, language);
  return (
    <section {...kept} className={styles.panel} data-testid="group-goals">
      <h2><FactWord topic="word.group.goals" label={t('goalsUi.group.title')} /></h2>
      {group.options.length > 0 && (
        <>
          <p>{t(`goalsUi.group.${group.part}`, { count: group.pick, date })}</p>
          <ul className={gstyles.goals}>
            {group.options.map((g) => (
              <GoalCard key={g.id} goal={g}>
                {decides && (
                  <FocusButton
                    focusKey={`group-goal-${g.id}`}
                    disabled={busy}
                    aria-pressed={chosen.includes(g.id)}
                    selected={chosen.includes(g.id)}
                    aria-label={t('goalsUi.group.pickThis', { goal: t(g.nameKey, g.params) })}
                    onPress={() => setPicked(togglePick(chosen, g.id, group.pick))}
                  >
                    {t(chosen.includes(g.id) ? 'goalsUi.group.picked' : 'goalsUi.group.pick')}
                  </FocusButton>
                )}
              </GoalCard>
            ))}
          </ul>
          {decides && (
            <div className={styles.actions}>
              <FocusButton
                variant="primary"
                focusKey="group-goals-confirm"
                disabled={busy || chosen.length !== group.pick}
                onPress={() =>
                  void actions
                    .dispatch({ type: group.part === 'leader' ? 'chooseGroupGoals' : 'voteGroupGoals', ids: chosen })
                    .then(() => setPicked(null))
                }
              >
                {t(group.part === 'leader' ? 'goalsUi.group.confirm' : 'goalsUi.group.vote')}
              </FocusButton>
              {group.ballot && <span className={styles.dim}>{t('goalsUi.group.voted')}</span>}
            </div>
          )}
        </>
      )}
      {group.active.length > 0 && (
        <ul className={gstyles.goals} data-testid="group-goals-active">
          {group.active.map((g) => (
            <GoalCard key={g.id} goal={g} />
          ))}
        </ul>
      )}
      {group.options.length === 0 && group.active.length === 0 && <p className={styles.dim}>{t('goalsUi.group.none')}</p>}
      <p className={styles.dim}>{t(group.part === 'leader' ? 'goalsUi.group.approvalOwn' : 'goalsUi.group.approval')}</p>
      {group.history.length > 0 && (
        <>
          <h3><FactWord topic="word.career.goalsClosed" label={t('goalsUi.closed')} /></h3>
          <ClosedGoals list={group.history} limit={4} />
        </>
      )}
    </section>
  );
}
