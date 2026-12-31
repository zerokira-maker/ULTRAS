import { useTranslation } from 'react-i18next';
import type { ClubAffairsView } from '@/sim/club/views';
import { FocusStop } from '../../components/FocusStop';
import { formatCurrency, formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useLanguage } from '../shared';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import fstyles from '../football/football.module.css';

/** What the curva has cost the club this season. */
export function Sanctions({ sanctions }: { sanctions: ClubAffairsView['sanctions'] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { fines, total, closures, list } = sanctions;
  return (
    <section
      className={styles.panel}
      aria-labelledby="society-sanctions-title"
      data-testid="society-sanctions"
    >
      <h2 id="society-sanctions-title">
        <FactWord topic="word.society.sanctions" label={t('clubUi.sanctions.title')} />
      </h2>
      {list.length === 0 ? (
        <p className={styles.dim}>{t('clubUi.sanctions.empty')}</p>
      ) : (
        <>
          <dl className={fstyles.kv}>
            <dt>{t('clubUi.sanctions.fines')}</dt>
            <dd>{fines}</dd>
            <dt>{t('clubUi.sanctions.total')}</dt>
            <dd>{formatCurrency(total, language)}</dd>
            <dt>{t('clubUi.sanctions.closures')}</dt>
            <dd>{closures}</dd>
          </dl>
          <ul className={styles.list}>
            {list.map((s) => (
              <FocusStop key={s.id} className={cstyles.item}>
                {s.amount === null
                  ? t('clubUi.sanctions.closed')
                  : t('clubUi.sanctions.fine', { amount: formatCurrency(s.amount, language) })}
                <span className={cstyles.sub}>{formatDate(s.date, language, false)}</span>
              </FocusStop>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
