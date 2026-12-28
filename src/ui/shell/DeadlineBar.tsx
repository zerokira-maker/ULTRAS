import { useTranslation } from 'react-i18next';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { whenKey } from '../screens/justice/logic';
import { uiStore } from '../uiStore';
import type { Deadline } from './logic';
import styles from '../screens/screens.module.css';
import shellStyles from './shell.module.css';

/** The choices about to expire, on every screen: the closest one, and how many others. */
export function DeadlineBar({ due }: { due: readonly (Deadline & { messageId: string | null })[] }) {
  const { t } = useTranslation();
  const first = due[0];
  if (!first) return null;
  const { task, daysLeft, messageId } = first;
  return (
    <FocusRegion focusKey="deadline">
      <div className={`${styles.matchdayBar} ${shellStyles.deadline}`} data-testid="deadline-bar">
        <div>
          <strong>
            {t('shell.due', { when: t(`justiceUi.when.${whenKey(daysLeft)}`, { days: daysLeft }) })}:{' '}
            {t(task.titleKey, task.params)}
          </strong>
          <div className={styles.dim}>{due.length > 1 ? t('shell.dueOthers', { count: due.length - 1 }) : t('shell.dueHint')}</div>
        </div>
        {messageId !== null && (
          <FocusButton focusKey="deadline-open" onPress={() => uiStore.getState().openMessage(messageId)}>
            {t('shell.choose')}
          </FocusButton>
        )}
      </div>
    </FocusRegion>
  );
}
