import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { ClosedTrialView, JusticeView } from '@/sim/law/views';
import { SortHeader, TableBox, useSort } from '../../components/Table';
import type { SortColumns } from '../../components/sorting';
import { formatCurrency, formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useLanguage } from '../shared';
import { sortClosed } from './logic';
import { Cap, FocusRow } from './Parts';
import styles from '../screens.module.css';
import gstyles from '../group/group.module.css';

const closedColumns = (t: TFunction): SortColumns<ClosedTrialView, 'date' | 'who' | 'charge' | 'outcome' | 'fine' | 'months'> => ({
  date: { value: (x) => x.closedOn, dir: 'desc' },
  who: { value: (x) => x.name, dir: 'asc' },
  charge: { value: (x) => t(`justiceUi.charge.${x.charge}`), dir: 'asc' },
  outcome: { value: (x) => t(`justiceUi.outcome.${x.outcome}`), dir: 'asc' },
  fine: { value: (x) => x.fine, dir: 'desc' },
  months: { value: (x) => x.months, dir: 'desc' },
});

type LegalCase = JusticeView['protagonist']['record'][number];
const recordColumns = (t: TFunction): SortColumns<LegalCase, 'date' | 'kind' | 'status' | 'months'> => ({
  date: { value: (c) => c.openedOn, dir: 'desc' },
  kind: { value: (c) => t(`law.case.${c.kind}`), dir: 'asc' },
  status: { value: (c) => t(`justice.status.${c.status}`), dir: 'asc' },
  months: { value: (c) => c.months ?? null, dir: 'desc' },
});

export function ClosedTrials({ trials }: { trials: readonly ClosedTrialView[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const rows = useMemo(() => sortClosed(trials), [trials]);
  const { sorted, head } = useSort(rows, useMemo(() => closedColumns(t), [t]), { key: 'date', dir: 'desc' });
  return (
    <section className={styles.panel} aria-labelledby="justice-closed-title">
      <h2 id="justice-closed-title">{t('justiceUi.closed.title')}</h2>
      {trials.length === 0 ? (
        <p className={styles.dim}>{t('justiceUi.closed.none')}</p>
      ) : (
        <TableBox>
          <table className={gstyles.dense} data-testid="justice-closed">
            <thead>
              <tr>
                <SortHeader label={t('justice.record.date')} {...head('date')} className={gstyles.left} />
                <SortHeader label={t('justiceUi.closed.who')} {...head('who')} className={gstyles.left} />
                <SortHeader label={t('justiceUi.closed.charge')} {...head('charge')} className={gstyles.left} />
                <SortHeader label={t('justiceUi.closed.outcome')} {...head('outcome')} topic="word.justice.outcome" className={gstyles.left} />
                <SortHeader label={t('justiceUi.closed.fine')} {...head('fine')} />
                <SortHeader label={t('justiceUi.closed.months')} {...head('months')} />
              </tr>
            </thead>
            <tbody>
              {sorted.map((x) => (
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
        </TableBox>
      )}
    </section>
  );
}

/** Everything the questura has on the protagonist, trials or not. */
export function Record({ record }: Pick<JusticeView['protagonist'], 'record'>) {
  const { t } = useTranslation();
  const language = useLanguage();
  const rows = useMemo(() => [...record].reverse(), [record]);
  const { sorted, head } = useSort(rows, useMemo(() => recordColumns(t), [t]), { key: 'date', dir: 'desc' });
  return (
    <section className={styles.panel} aria-labelledby="justice-record-title">
      <h2 id="justice-record-title">
        <FactWord topic="word.justice.record" label={t('justiceUi.record')} />
      </h2>
      {record.length === 0 ? (
        <p className={styles.dim}>{t('justice.record.empty')}</p>
      ) : (
        <TableBox>
          <table className={gstyles.dense} data-testid="justice-record">
            <thead>
              <tr>
                <SortHeader label={t('justice.record.date')} {...head('date')} className={gstyles.left} />
                <SortHeader label={t('justice.record.kind')} {...head('kind')} className={gstyles.left} />
                <SortHeader label={t('justice.record.status')} {...head('status')} className={gstyles.left} />
                <SortHeader label={t('justice.record.months')} {...head('months')} />
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => (
                <FocusRow key={c.id}>
                  <td className={gstyles.left}>{formatDate(c.openedOn, language, false)}</td>
                  <td className={gstyles.left}>{t(`law.case.${c.kind}`)}</td>
                  <td className={gstyles.left}>{t(`justice.status.${c.status}`)}</td>
                  <td>{c.months ?? '—'}</td>
                </FocusRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      )}
    </section>
  );
}
