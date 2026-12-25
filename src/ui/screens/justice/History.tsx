import { useTranslation } from 'react-i18next';
import type { ClosedTrialView, JusticeView } from '@/sim/law/views';
import { formatCurrency, formatDate } from '../../format';
import { useLanguage } from '../shared';
import { sortClosed } from './logic';
import { Cap, FocusRow } from './Parts';
import styles from '../screens.module.css';
import gstyles from '../group/group.module.css';

export function ClosedTrials({ trials }: { trials: readonly ClosedTrialView[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <section className={styles.panel} aria-labelledby="justice-closed-title">
      <h2 id="justice-closed-title">{t('justiceUi.closed.title')}</h2>
      {trials.length === 0 ? (
        <p className={styles.dim}>{t('justiceUi.closed.none')}</p>
      ) : (
        <div className={gstyles.tableWrap}>
          <table className={gstyles.dense} data-testid="justice-closed">
            <thead>
              <tr>
                <th scope="col" className={gstyles.left}>
                  {t('justice.record.date')}
                </th>
                <th scope="col" className={gstyles.left}>
                  {t('justiceUi.closed.who')}
                </th>
                <th scope="col" className={gstyles.left}>
                  {t('justiceUi.closed.charge')}
                </th>
                <th scope="col" className={gstyles.left}>
                  {t('justiceUi.closed.outcome')}
                </th>
                <th scope="col">{t('justiceUi.closed.fine')}</th>
                <th scope="col">{t('justiceUi.closed.months')}</th>
              </tr>
            </thead>
            <tbody>
              {sortClosed(trials).map((x) => (
                <FocusRow key={x.id}>
                  <td className={gstyles.left}>{formatDate(x.closedOn, language, false)}</td>
                  <td className={gstyles.left}>
                    {x.name} {x.own && <span className={gstyles.badge}>{t('justiceUi.you')}</span>}
                  </td>
                  <td className={gstyles.left}>
                    <Cap>{t(`justiceUi.charge.${x.charge}`)}</Cap>
                  </td>
                  <td className={gstyles.left}>
                    <Cap>{t(`justiceUi.outcome.${x.outcome}`)}</Cap>
                  </td>
                  <td>{x.fine > 0 ? formatCurrency(x.fine, language) : '—'}</td>
                  <td>{x.months > 0 ? x.months : '—'}</td>
                </FocusRow>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Everything the questura has on the protagonist, trials or not. */
export function Record({ record }: Pick<JusticeView['protagonist'], 'record'>) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <section className={styles.panel} aria-labelledby="justice-record-title">
      <h2 id="justice-record-title">{t('justiceUi.record')}</h2>
      {record.length === 0 ? (
        <p className={styles.dim}>{t('justice.record.empty')}</p>
      ) : (
        <div className={gstyles.tableWrap}>
          <table className={gstyles.dense} data-testid="justice-record">
            <thead>
              <tr>
                <th scope="col" className={gstyles.left}>
                  {t('justice.record.date')}
                </th>
                <th scope="col" className={gstyles.left}>
                  {t('justice.record.kind')}
                </th>
                <th scope="col" className={gstyles.left}>
                  {t('justice.record.status')}
                </th>
                <th scope="col">{t('justice.record.months')}</th>
              </tr>
            </thead>
            <tbody>
              {[...record].reverse().map((c) => (
                <FocusRow key={c.id}>
                  <td className={gstyles.left}>{formatDate(c.openedOn, language, false)}</td>
                  <td className={gstyles.left}>{t(`law.case.${c.kind}`)}</td>
                  <td className={gstyles.left}>{t(`justice.status.${c.status}`)}</td>
                  <td>{c.months ?? '—'}</td>
                </FocusRow>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
