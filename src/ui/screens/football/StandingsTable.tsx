import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StandingRowView } from '@/sim/football/views';
import { CellChange } from '../../components/Figure';
import { SortHeader, TableBox } from '../../components/Table';
import { changeOf } from '../../changes';
import { FactWord } from '../../guide/Words';
import { ClubLink, FormChips } from './common';
import { nextSort, sortStandings, type SortState, type StandingSortKey } from './logic';
import styles from './football.module.css';
import screenStyles from '../screens.module.css';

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

export function StandingsTable({
  rows,
  showForm,
  trendId = null,
}: {
  rows: readonly StandingRowView[];
  showForm: boolean;
  /** Of the table and its season, to say who went up or down since it was last looked at. Null: a season that is over. */
  trendId?: string | null;
}) {
  const { t } = useTranslation();
  const [sort, setSort] = useState<SortState<StandingSortKey>>({ key: 'pos', dir: 'asc' });
  const sorted = useMemo(() => sortStandings(rows, sort), [rows, sort]);
  // A place gained stays marked until somebody plays again, whatever the day.
  const played = rows.reduce((sum, r) => sum + r.played, 0);
  const moment = String(played);
  // Before the first match the order says nothing.
  const trend = played > 0 ? trendId : null;
  // The first place is the highest: up the table is a higher number.
  const climbs = rows.map((r) => trend !== null && changeOf(`${trend}:${r.clubId}`, -r.pos, moment) !== null);
  const header = (key: StandingSortKey, dir: 'asc' | 'desc', left = false) => (
    <SortHeader
      key={key}
      label={t(`standings.column.${key}.short`)}
      name={t(`standings.column.${key}.long`)}
      topic={key === 'pos' || key === 'club' ? undefined : `word.table.${key}`}
      dir={sort.key === key ? sort.dir : null}
      onSort={() => setSort((s) => nextSort(s, key, dir))}
      className={left ? styles.left : undefined}
    />
  );

  return (
    <>
      <TableBox>
        <table className={styles.dense} data-testid="standings-table">
          <thead>
            <tr>
              {header('pos', 'asc')}
              {header('club', 'asc', true)}
              {COLUMNS.map((c) => header(c.key, c.dir))}
              {showForm && (
                <th scope="col">
                  <FactWord topic="word.table.form" label={t('standings.column.form.short')} />
                </th>
              )}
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
                  {trend === null ? (
                    r.pos
                  ) : (
                    <CellChange id={`${trend}:${r.clubId}`} value={-r.pos} better={r.followed ? 'higher' : 'neither'} moment={moment} arrowOnly={false}>
                      {r.pos}
                    </CellChange>
                  )}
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
      </TableBox>
      {climbs.includes(true) && <p className={screenStyles.dim}>{t('standings.trend')}</p>}
    </>
  );
}
