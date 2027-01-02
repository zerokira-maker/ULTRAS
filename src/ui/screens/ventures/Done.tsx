import { useTranslation } from 'react-i18next';
import type { VentureRecordView } from '@/sim/ventures/views';
import { FocusStop } from '../../components/FocusStop';
import { formatDate } from '../../format';
import { useLanguage } from '../shared';
import { Told, useSay } from './Parts';
import styles from '../screens.module.css';
import vstyles from './ventures.module.css';

const won = (r: VentureRecordView) => r.outcome === 'triumph' || r.outcome === 'costly';

function Record({ record: r }: { record: VentureRecordView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const say = useSay();
  return (
    <>
      <h3>{say(r.title)}</h3>
      <span>
        <strong className={won(r) ? vstyles.better : vstyles.worse}>{t(`ventureUi.outcome.${r.outcome}`)}</strong>
        <span className={styles.dim}> · {formatDate(r.on, language, false)}</span>
      </span>
      {r.text && <p className={vstyles.scene}>{say(r.text)}</p>}
      {r.reveal && (
        <>
          <strong>{t('ventureUi.truthWas')}</strong>
          <p className={vstyles.scene}>{say(r.reveal)}</p>
        </>
      )}
    </>
  );
}

/** How the last story has just ended. */
export function Outcome({ record }: { record: VentureRecordView }) {
  return (
    <div data-testid="venture-outcome" data-outcome={record.outcome}>
      <Told good={won(record)}>
        <Record record={record} />
      </Told>
    </div>
  );
}

export function Done({ records, total, count }: { records: readonly VentureRecordView[]; count: number; total: number }) {
  const { t } = useTranslation();
  return (
    <section className={styles.panel} aria-labelledby="venture-done">
      <h2 id="venture-done">{t('ventureUi.doneTitle')}</h2>
      <p className={styles.dim}>{t('ventureUi.doneCount', { done: count, total })}</p>
      <ul className={styles.list} data-testid="venture-done">
        {records.map((r) => (
          <FocusStop key={r.id} focusKey={`venture-done-${r.id}`} className={vstyles.theory}>
            <Record record={r} />
          </FocusStop>
        ))}
      </ul>
    </section>
  );
}
