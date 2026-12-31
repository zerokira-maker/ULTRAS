import { useTranslation } from 'react-i18next';
import type { InboxMessage } from '@/core/world';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { Failure, Loading } from '../components/States';
import { FactWord } from '../guide/Words';
import { NamedText } from '../components/NamedText';
import { formatCurrency, formatDate } from '../format';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';

/**
 * Choices of a decision message (getDecision); resolved decisions show the choice taken.
 * Like in the tasks, their risk (riskHint) is left out on purpose: the protagonist does not know everything.
 */
export function DecisionPanel({ message }: { message: InboxMessage }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getDecision(message.id), [snapshot, message.id]);
  const d = q.data;
  if (!d) return q.errorKey ? <Failure errorKey={q.errorKey} onRetry={q.retry} /> : <Loading />;

  if (d.resolved) {
    return (
      <div data-testid="decision-resolved">
        {d.chosenTextKey ? (
          <NamedText
            slot="resolved"
            className={styles.notice}
            text={t(d.auto ? 'inboxExt.autoResolved' : 'inboxExt.resolved', { choice: t(d.chosenTextKey, d.params) })}
            people={message.people}
            messageId={message.id}
          />
        ) : (
          <p className={styles.notice}>{t('inboxExt.resolvedNoChoice')}</p>
        )}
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
      <ul className={styles.list}>
        {d.choices.map((c) => (
          <li key={c.id}>
            <FocusButton
              className={cstyles.choice}
              disabled={busy || !c.available}
              onPress={() => void actions.dispatch({ type: 'resolveDecision', messageId: message.id, choiceId: c.id })}
            >
              <span>{t(c.textKey, d.params)}</span>
              {!c.available && <span className={cstyles.risk}>{t('inboxExt.unavailable')}</span>}
            </FocusButton>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Apply for a role the message says was just freed, while it can still be had. */
export function VacancyPanel({ message }: { message: InboxMessage }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getCareerOptions(), [snapshot]);
  if (!q.data) return q.errorKey ? <Failure errorKey={q.errorKey} onRetry={q.retry} /> : <Loading />;
  return (
    <div data-testid="vacancy-panel">
      {(message.vacancies ?? []).map((roleId) => {
        const role = q.data?.roles.find((r) => r.roleId === roleId);
        if (role?.applied)
          return (
            <p key={roleId} className={styles.notice}>
              {t('inboxExt.applied', { roleId })}
            </p>
          );
        if (!role || role.blockers.length > 0) return null;
        return (
          <div key={roleId} className={styles.actions}>
            <FocusButton
              variant="primary"
              disabled={busy}
              onPress={() => void actions.dispatch({ type: 'applyForRole', roleId })}
            >
              {t('inboxExt.apply', { roleId })}
            </FocusButton>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Approach choice of a task message (getTasks); a task no longer active shows its outcome.
 * The risk and the chance of an approach (riskHint, successHint) are left out on purpose, see DecisionPanel.
 */
export function TaskPanel({ message }: { message: InboxMessage }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getTasks(), [snapshot]);
  if (!q.data) return q.errorKey ? <Failure errorKey={q.errorKey} onRetry={q.retry} /> : <Loading />;
  const task = q.data.active.find((x) => x.id === message.refId);
  if (!task) {
    const record = q.data.history.find((h) => h.id === message.refId);
    return (
      <>
        <p className={styles.notice} data-testid="task-closed">
          {record ? t(`inboxExt.taskOutcome.${record.outcome}`) : t('inboxExt.taskClosed')}
        </p>
        {record?.by && record.trust ? (
          <p data-testid="task-trust">
            {t(`inboxExt.trust.${record.trust > 0 ? 'up' : 'down'}`, { name: record.by })}
            {record.streak && record.streak >= 2 ? ` ${t('inboxExt.trust.streak', { count: record.streak })}` : ''}
            {record.streak && record.streak <= -2 ? ` ${t('inboxExt.trust.missed', { count: -record.streak })}` : ''}
          </p>
        ) : null}
      </>
    );
  }
  const chosen = task.approachId !== null;
  return (
    <div data-testid="task-panel">
      {task.assignedBy ? (
        <NamedText
          slot="assigned"
          className={styles.dim}
          testId="task-facts"
          text={t('inboxExt.assignedBy', { name: task.assignedBy.name })}
          people={[
            {
              id: task.assignedBy.id,
              name: task.assignedBy.name,
              // Not among the people of the message: the screen then opens the own group.
              groupId: message.people?.find((x) => x.id === task.assignedBy?.id)?.groupId ?? null,
              former: message.people?.find((x) => x.id === task.assignedBy?.id)?.former,
            },
          ]}
          messageId={message.id}
          after={` · ${t('inboxExt.dueOn', { date: formatDate(task.dueOn, language, false) })}`}
        />
      ) : (
        <p className={styles.dim} data-testid="task-facts">
          {t('inboxExt.dueOn', { date: formatDate(task.dueOn, language, false) })}
        </p>
      )}
      {task.trust && (
        <p className={cstyles.trust}>
          <FactWord topic="word.career.trust" label={t(`inboxExt.trust.${task.trust}`)} />
        </p>
      )}
      {task.important && <p className={styles.notice} data-testid="task-important">{t('inboxExt.trust.important')}</p>}
      {chosen && (
        <NamedText
          slot="approach"
          className={styles.notice}
          text={t('inboxExt.approachChosen', {
            approach: t(
              task.approaches.find((a) => a.id === task.approachId)?.textKey ?? 'inboxExt.taskClosed',
              task.params,
            ),
          })}
          people={message.people}
          messageId={message.id}
        />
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
              {a.cost > 0 && (
                <span className={cstyles.risk}>{t('inboxExt.cost', { cost: formatCurrency(a.cost, language) })}</span>
              )}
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
