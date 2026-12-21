import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { formatCurrency, formatDate } from '../format';
import { QueryView } from './football/common';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';

/** Questura and justice (sez. 19): heat, DASPO, legal record, legal fund, questore. */
export function JusticeScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getJustice(), [snapshot]);
  const v = q.data;
  const date = (d: string) => formatDate(d, language, false);
  return (
    <section className={styles.screen} aria-labelledby="justice-title">
      <h1 id="justice-title">{t('justice.title')}</h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={v !== null}>
        {v && (
          <>
            <div className={styles.grid}>
              <div className={styles.panel} data-testid="justice-protagonist">
                <h2>{t('justice.you.title')}</h2>
                <p>{t('justice.heat', { heat: v.protagonist.heat })}</p>
                {v.protagonist.daspo ? (
                  <p role="status" data-testid="justice-daspo">
                    {t('justice.daspo.active', {
                      until: date(v.protagonist.daspo.until),
                      days: v.protagonist.daspo.daysLeft,
                    })}
                    {v.protagonist.daspo.reporting ? ` · ${t('justice.daspo.reporting')}` : ''}
                  </p>
                ) : (
                  <p className={styles.dim}>{t('justice.daspo.none')}</p>
                )}
                {v.lastConvocation && (
                  <p className={styles.dim}>{t('justice.convocation', { date: date(v.lastConvocation) })}</p>
                )}
                <p className={styles.dim}>
                  {t('justice.money', { money: formatCurrency(v.protagonist.personalMoney, language) })}
                </p>
              </div>
              <div className={styles.panel} data-testid="justice-group">
                <h2>{t('justice.group.title')}</h2>
                {v.group ? (
                  <>
                    <p>{t('justice.group.heat', { name: v.group.name, heat: v.group.heat })}</p>
                    <p>{t('justice.group.legalFund', { amount: formatCurrency(v.group.legalFund, language) })}</p>
                    <p className={styles.dim}>
                      {v.group.strictChecks
                        ? t('justice.group.strict', { threshold: v.thresholds.strictChecks })
                        : t('justice.group.normal', { threshold: v.thresholds.strictChecks })}
                    </p>
                    <p className={styles.dim}>
                      {v.group.lastSearch
                        ? t('justice.group.lastSearch', { date: date(v.group.lastSearch) })
                        : t('justice.group.noSearch', { threshold: v.thresholds.search })}
                    </p>
                  </>
                ) : (
                  <p className={styles.dim}>{t('justice.group.none')}</p>
                )}
              </div>
              <div className={styles.panel} data-testid="justice-questore">
                <h2>{t('justice.questore.title')}</h2>
                <p>{t('justice.questore.severity', { value: v.questore.severity, min: v.questore.min, max: v.questore.max })}</p>
                <p className={styles.dim}>{t('justice.questore.since', { date: date(v.questore.since) })}</p>
              </div>
            </div>
            <h2>{t('justice.record.title')}</h2>
            {v.protagonist.record.length === 0 ? (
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
                    {[...v.protagonist.record].reverse().map((c) => (
                      <tr key={c.id}>
                        <td className={gstyles.left}>{date(c.openedOn)}</td>
                        <td className={gstyles.left}>{t(`law.case.${c.kind}`)}</td>
                        <td className={gstyles.left}>{t(`justice.status.${c.status}`)}</td>
                        <td>{c.months ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <h2>{t('justice.members.title')}</h2>
            {v.members.length === 0 ? (
              <p className={styles.dim}>{t('justice.members.empty')}</p>
            ) : (
              <div className={gstyles.tableWrap}>
                <table className={gstyles.dense} data-testid="justice-members">
                  <thead>
                    <tr>
                      <th scope="col" className={gstyles.left}>
                        {t('justice.members.name')}
                      </th>
                      <th scope="col">{t('justice.members.heat')}</th>
                      <th scope="col" className={gstyles.left}>
                        {t('justice.members.daspo')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.members.map((m) => (
                      <tr key={m.id}>
                        <td className={gstyles.left}>{m.name}</td>
                        <td>{m.heat}</td>
                        <td className={gstyles.left}>
                          {m.daspoUntil ? t('justice.members.until', { date: date(m.daspoUntil) }) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </QueryView>
    </section>
  );
}
