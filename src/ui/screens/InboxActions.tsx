import { useTranslation } from 'react-i18next';
import type { InboxMessage } from '@/core/world';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { formatCurrency, formatDate } from '../format';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';

/** Choices of a decision message (getDecision); resolved decisions show the choice taken. */
export function DecisionPanel({ message }: { message: InboxMessage }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getDecision(message.id), [snapshot, message.id]);
  const d = q.data;
  if (!d) return q.errorKey ? <p role="alert">{t(q.errorKey)}</p> : null;

  if (d.resolved) {
    return (
      <div data-testid="decision-resolved">
        <p className={styles.notice}>
          {d.chosenTextKey
            ? t(d.auto ? 'inboxExt.autoResolved' : 'inboxExt.resolved', { choice: t(d.chosenTextKey, d.params) })
            : t('inboxExt.resolvedNoChoice')}
        </p>
      </div>
    );
  }
  return (
    <div data-testid="decision-choices">
      {d.eventId.startsWith('clash.') && (
        <p className={styles.notice} data-testid="clash-facts">
          {t(`inboxExt.clashFacts.${d.eventId.slice('clash.'.length)}`, d.params)}
        </p>
      )}
      {d.expiresOn && <p className={styles.dim}>{t('inboxExt.expires', { date: formatDate(d.expiresOn, language, false) })}</p>}
      <ul className={styles.list}>
        {d.choices.map((c) => (
          <li key={c.id}>
            <FocusButton
              className={cstyles.choice}
              disabled={busy || !c.available}
              onPress={() => void actions.dispatch({ type: 'resolveDecision', messageId: message.id, choiceId: c.id })}
            >
              <span>{t(c.textKey, d.params)}</span>
              {c.riskHint && <span className={cstyles.risk}>{t(`risk.${c.riskHint}`)}</span>}
              {!c.available && <span className={cstyles.risk}>{t('inboxExt.unavailable')}</span>}
            </FocusButton>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Approach choice of a task message (getTasks); a task no longer active shows its outcome. */
export function TaskPanel({ message }: { message: InboxMessage }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getTasks(), [snapshot]);
  if (!q.data) return q.errorKey ? <p role="alert">{t(q.errorKey)}</p> : null;
  const task = q.data.active.find((x) => x.id === message.refId);
  if (!task) {
    const record = q.data.history.find((h) => h.id === message.refId);
    return (
      <p className={styles.notice} data-testid="task-closed">
        {record ? t(`inboxExt.taskOutcome.${record.outcome}`) : t('inboxExt.taskClosed')}
      </p>
    );
  }
  const chosen = task.approachId !== null;
  return (
    <div data-testid="task-panel">
      <p className={styles.dim}>
        {task.assignedBy ? t('inboxExt.assignedBy', { name: task.assignedBy.name }) + ' · ' : ''}
        {t('inboxExt.dueOn', { date: formatDate(task.dueOn, language, false) })}
      </p>
      {chosen && (
        <p className={styles.notice}>
          {t('inboxExt.approachChosen', {
            approach: t(task.approaches.find((a) => a.id === task.approachId)?.textKey ?? 'inboxExt.taskClosed'),
          })}
        </p>
      )}
      <ul className={styles.list}>
        {task.approaches.map((a) => (
          <li key={a.id}>
            <FocusButton
              className={cstyles.choice}
              disabled={busy || chosen || !a.available}
              onPress={() => void actions.dispatch({ type: 'chooseTaskApproach', taskId: task.id, approachId: a.id })}
            >
              <span>{t(a.textKey, task.params)}</span>
              <span className={cstyles.risk}>
                {t('inboxExt.successChance', { chance: t(`careerScreen.chanceLevel.${a.successHint}`) })}
                {a.riskHint ? ` · ${t(`risk.${a.riskHint}`)}` : ''}
                {a.cost > 0 ? ` · ${t('inboxExt.cost', { cost: formatCurrency(a.cost, language) })}` : ''}
              </span>
            </FocusButton>
          </li>
        ))}
      </ul>
      {!chosen && (
        <div className={styles.actions}>
          <FocusButton variant="danger" disabled={busy} onPress={() => void actions.dispatch({ type: 'declineTask', taskId: task.id })}>
            {t('inboxExt.decline')}
          </FocusButton>
        </div>
      )}
    </div>
  );
}
