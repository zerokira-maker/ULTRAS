/** A goal as the panels show it: what to do, how far it is, by when, what it is worth. */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ClosedGoalView, GoalView } from '@/sim/goals/views';
import { NameLink } from '../../components/NameLink';
import { splitNames } from '../../components/splitNames';
import { formatList, formatSeason, formatShortDate } from '../../format';
import { uiStore } from '../../uiStore';
import { useLanguage } from '../shared';
import styles from '../screens.module.css';
import gstyles from './goals.module.css';
import { figureText } from './logic';

export function GoalCard({ goal, brief = false, children }: { goal: GoalView; brief?: boolean; children?: ReactNode }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const figure = figureText(t, goal, language);
  const name = t(goal.nameKey, goal.params);
  return (
    <li className={gstyles.goal} data-testid="goal" data-goal={goal.goalId}>
      <div className={gstyles.head}>
        <strong>{name}</strong>
        {figure && <span className={gstyles.figure}>{figure}</span>}
      </div>
      {goal.progress !== null && (
        <div
          className={gstyles.track}
          role="progressbar"
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(goal.progress * 100)}
        >
          <div className={gstyles.fill} style={{ width: `${Math.round(goal.progress * 100)}%` }} />
        </div>
      )}
      {!brief && (
        <p>
          {splitNames(t(goal.bodyKey, goal.params), goal.person ? [goal.person] : []).map(({ text, person }, i) =>
            person ? (
              <NameLink key={i} onPress={() => uiStore.getState().openMember(person.id)}>
                {text}
              </NameLink>
            ) : (
              text
            ),
          )}
        </p>
      )}
      <p className={styles.dim}>
        {goal.paused ? t(`goalsUi.paused.${goal.paused}`) : t('goalsUi.due', { date: formatShortDate(goal.dueOn, language) })}
        {!brief && ` · ${t('goalsUi.reward', { list: formatList(goal.rewards.map((r) => t(`goalsUi.rewardTag.${r}`)), language) })}`}
      </p>
      {children && <div className={styles.actions}>{children}</div>}
    </li>
  );
}

export function ClosedGoals({ list, limit = 6 }: { list: ClosedGoalView[]; limit?: number }) {
  const { t } = useTranslation();
  if (list.length === 0) return <p className={styles.dim}>{t('goalsUi.noneClosed')}</p>;
  return (
    <ul className={styles.list} data-testid="closed-goals">
      {list.slice(0, limit).map((g, i) => (
        <li key={`${g.goalId}-${g.closedOn}-${i}`} className={gstyles.head}>
          <span>{t(g.nameKey, g.params)}</span>
          <span className={`${styles.dim} ${gstyles.outcome}`}>
            {t(`goalsUi.outcome.${g.outcome}`)} · {formatSeason(g.season)}
          </span>
        </li>
      ))}
    </ul>
  );
}
