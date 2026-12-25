import { useTranslation } from 'react-i18next';
import { formatDate, formatList } from '../../format';
import { useSimQuery } from '../../sim/useSimQuery';
import { useGameStore } from '../../store/gameStore';
import { useLanguage } from '../shared';
import { approvedFor } from './logic';
import styles from '../screens.module.css';

/** The decision of the whole curva that holds for a match, if there is one (match plan screen). */
export function CommonLine({ matchId }: { matchId: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getCurvaLife(), [snapshot]);
  const decision = q.data && approvedFor(q.data.table, matchId);
  if (!decision) return null;
  return (
    <p className={styles.notice} data-testid="plan-common">
      {t('curvaUi.table.decision.approved', {
        decision: t(`curva.common.${decision.kind}.name`),
        group: decision.group,
        date: formatDate(decision.dueOn, language, false),
      })}{' '}
      {t('curvaUi.table.joined', { groups: formatList(decision.joined, language) })}
    </p>
  );
}
