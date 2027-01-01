import { useTranslation } from 'react-i18next';
import { diffDays } from '@/core/date';
import type { TaskView } from '@/sim/career/views';
import { FocusButton } from '../../components/FocusButton';
import { formatCurrency } from '../../format';
import { FactWord } from '../../guide/Words';
import { useSimQuery } from '../../sim/useSimQuery';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { FIRST_DECISION_KEY, useLanguage, whenText } from '../shared';
import { TODO_LIMIT, todoList, type Todo } from './todo';
import styles from '../screens.module.css';
import hstyles from './home.module.css';
import { Icon } from '../../art/icons';
import { TODO_ICON } from '../../art/iconMap';

/** The three most pressing things that wait for him, each with its button. */
export function TodoPanel({ tasks }: { tasks: readonly TaskView[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot)!;
  const q = useSimQuery((c) => Promise.all([c.getCareerOptions(), c.getMatchPlans(1)]), [snapshot]);
  const [options, plans] = q.data ?? [];
  const decisions = snapshot.inbox.filter((m) => m.kind === 'decision' && m.resolved !== true);
  const all = todoList({
    today: snapshot.date,
    money: snapshot.protagonist.personalMoney,
    decisions,
    tasks,
    options: options ?? null,
    next: plans?.[0] ?? null,
  });
  const shown = all.slice(0, TODO_LIMIT);
  const keyOf = (x: Todo, i: number) => (i === 0 && x.kind === 'decision' ? FIRST_DECISION_KEY : `todo-${x.kind}-${x.id}`);
  const kept = useKeptFocus(q.data, [...shown.map(keyOf), 'todo-inbox']);
  const hidden = decisions.length - shown.filter((x) => x.kind === 'decision').length;

  const press = (x: Todo): void => {
    const ui = uiStore.getState();
    if (x.kind === 'decision') ui.openMessage(x.id);
    else if (x.kind === 'task') {
      const message = snapshot.inbox.find((m) => m.refId === x.id && m.kind === 'task');
      if (message) ui.openMessage(message.id);
      else ui.setScreen('inbox');
    } else if (x.kind === 'match') void actions.dispatch({ type: 'planMatch', matchId: x.id, attend: true });
    else if (x.kind === 'hub') void actions.dispatch({ type: 'visitHub' });
    else ui.setScreen(x.kind === 'leave' ? 'work' : 'career');
  };
  const note = (x: Todo): string =>
    [
      t(`homeTodo.${x.kind}.note`),
      x.dueOn && t('homeTodo.due', { when: whenText(t, diffDays(snapshot.date, x.dueOn)) }),
      x.cost !== null && t(x.cost > 0 ? 'homeTodo.cost' : 'homeTodo.free', { cost: formatCurrency(x.cost, language) }),
    ]
      .filter(Boolean)
      .join(' ');

  return (
    <section {...kept} className={`${styles.panel} ${hstyles.todo}`} aria-labelledby="todo-title" data-testid="todo">
      <h2 id="todo-title"><FactWord topic="word.home.todo" label={t('homeTodo.title')} /></h2>
      {shown.length === 0 ? (
        <p className={styles.dim}>{t('homeTodo.none')}</p>
      ) : (
        <ul className={styles.list} {...(decisions.length > 0 ? { 'data-testid': 'pending-decisions' } : {})}>
          {shown.map((x, i) => {
            const title = t(x.titleKey, x.params);
            return (
              <li key={`${x.kind}-${x.id}`} className={hstyles.todoRow} data-kind={x.kind}>
                <span className={hstyles.todoIcon}>
                  <Icon name={TODO_ICON[x.kind]} size={24} />
                </span>
                <div className={hstyles.todoText}>
                  <strong>{title}</strong>
                  <span className={styles.dim}>{note(x)}</span>
                </div>
                <FocusButton
                  focusKey={keyOf(x, i)}
                  variant={x.kind === 'decision' ? 'primary' : 'default'}
                  disabled={busy}
                  aria-label={`${t(`homeTodo.${x.kind}.button`)}: ${title}`}
                  onPress={() => press(x)}
                >
                  {t(`homeTodo.${x.kind}.button`)}
                </FocusButton>
              </li>
            );
          })}
        </ul>
      )}
      {hidden > 0 && (
        <div className={styles.actions}>
          <FocusButton focusKey="todo-inbox" onPress={() => uiStore.getState().setScreen('inbox')}>
            {t('homeTodo.more', { count: hidden })}
          </FocusButton>
        </div>
      )}
    </section>
  );
}
