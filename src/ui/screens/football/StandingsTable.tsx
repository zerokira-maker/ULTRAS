import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StandingRowView } from '@/sim/football/views';
import { FocusButton } from '../../components/FocusButton';
import { ClubLink, FormChips } from './common';
import { nextSort, sortStandings, type SortState, type StandingSortKey } from './logic';
import styles from './football.module.css';

const COLUMNS: { key: StandingSortKey; dir: 'asc' | 'desc' }[] = [
  { key: 'played', dir: 'desc' },
  { key: 'won', dir: 'desc' },
  { key: 'drawn', dir: 'desc' },
  { key: 'lost', dir: 'asc' },
  { key: 'gf', dir: 'desc' },
  { key: 'ga', dir: 'asc' },
  { key: 'gd', dir: 'desc' },
  { key: 'points', dir: 'desc' },
];

export function StandingsTable({ rows, showForm }: { rows: readonly StandingRowView[]; showForm: boolean }) {
  const { t } = useTranslation();
  const [sort, setSort] = useState<SortState<StandingSortKey>>({ key: 'pos', dir: 'asc' });
  const sorted = useMemo(() => sortStandings(rows, sort), [rows, sort]);
  const ariaSort = (key: StandingSortKey) =>
    sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const header = (key: StandingSortKey, dir: 'asc' | 'desc', label: string, left = false) => (
    <th scope="col" aria-sort={ariaSort(key)} className={left ? styles.left : undefined}>
      <FocusButton
        className={styles.sortButton}
        aria-label={t('standings.sortBy', { column: t(`standings.column.${key}.long`) })}
        onPress={() => setSort((s) => nextSort(s, key, dir))}
      >
        {label}
      </FocusButton>
    </th>
  );

  return (
    <div className={styles.tableWrap}>
      <table className={styles.dense} data-testid="standings-table">
        <thead>
          <tr>
            {header('pos', 'asc', t('standings.column.pos.short'))}
            {header('club', 'asc', t('standings.column.club.short'), true)}
            {COLUMNS.map((c) => (
              <th key={c.key} scope="col" aria-sort={ariaSort(c.key)}>
                <FocusButton
                  className={styles.sortButton}
                  aria-label={t('standings.sortBy', { column: t(`standings.column.${c.key}.long`) })}
                  onPress={() => setSort((s) => nextSort(s, c.key, c.dir))}
                >
                  {t(`standings.column.${c.key}.short`)}
                </FocusButton>
              </th>
            ))}
            {showForm && <th scope="col">{t('standings.column.form.short')}</th>}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr
              key={r.clubId}
              className={`${styles.row} ${r.followed ? styles.followed : ''}`}
              data-zone={r.zone ?? undefined}
              data-followed={r.followed || undefined}
            >
              <td>
                {r.pos}
                {r.zone && <span className={styles.srOnly}>{t(`football.zone.${r.zone}`)}</span>}
              </td>
              <td className={styles.left}>
                <ClubLink club={r.club} />
              </td>
              <td>{r.played}</td>
              <td>{r.won}</td>
              <td>{r.drawn}</td>
              <td>{r.lost}</td>
              <td>{r.gf}</td>
              <td>{r.ga}</td>
              <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
              <td>
                <strong>{r.points}</strong>
              </td>
              {showForm && (
                <td>
                  <FormChips form={r.form} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
