import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ArchivedRowView, StandingRowView } from '@/sim/football/views';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { formatSeason } from '../format';
import { ScreenWord } from '../guide/Words';
import { QueryView, TableSelector } from './football/common';
import { StandingsTable } from './football/StandingsTable';
import { zoneGaps, zoneRanges } from './football/logic';
import styles from './screens.module.css';
import fstyles from './football/football.module.css';

function archivedToRows(rows: readonly ArchivedRowView[], followedClubId: string): StandingRowView[] {
  return rows.map((r) => ({
    ...r,
    gd: r.gf - r.ga,
    form: [],
    zone: null,
    followed: r.clubId === followedClubId,
  }));
}

export function StandingsScreen() {
  const { t } = useTranslation();
  const date = useGameStore((s) => s.snapshot?.date);
  const followedClubId = useGameStore((s) => s.snapshot?.followedClub.id ?? '');
  const [tableChoice, setTableChoice] = useState<string | null>(null);
  /** null = current season. */
  const [pastSeason, setPastSeason] = useState<number | null>(null);

  const index = useSimQuery((c) => c.getCompetitions(), [date]);
  const honours = useSimQuery((c) => c.getHonours(), [date]);
  const tableId = tableChoice ?? index.data?.followedTableId ?? '';
  const current = useSimQuery(
    (c) => (tableId ? c.getStandings(tableId) : Promise.resolve(null)),
    [date, tableId],
  );
  const past = useSimQuery(
    (c) => (pastSeason === null ? Promise.resolve(null) : c.getPastSeason(pastSeason)),
    [pastSeason],
  );

  const seasons = honours.data?.cup.map((c) => c.season) ?? [];
  const olderSeason = pastSeason === null ? seasons[0] : seasons[seasons.indexOf(pastSeason) + 1];
  const newerSeason = pastSeason === null ? undefined : (seasons[seasons.indexOf(pastSeason) - 1] ?? null);

  const selectedTable = index.data?.leagues
    .flatMap((l) => l.tables.map((x) => ({ ...x, leagueId: l.id })))
    .find((x) => x.id === tableId);
  const pastRows = useMemo(() => {
    if (!past.data || !selectedTable) return [];
    const table = past.data.tables.find(
      (x) => x.leagueId === selectedTable.leagueId && x.poolLabel === selectedTable.poolLabel,
    );
    return table ? archivedToRows(table.rows, followedClubId) : [];
  }, [past.data, selectedTable, followedClubId]);

  const rows = pastSeason === null ? (current.data?.rows ?? []) : pastRows;
  const ours = rows.find((r) => r.followed);
  const zones = zoneRanges(rows);

  return (
    <section className={styles.screen} aria-labelledby="standings-title">
      <div className={styles.header}>
        <h1 id="standings-title"><ScreenWord screen="standings" label={t('standings.title')} /></h1>
        <span className={styles.dim}>
          {pastSeason === null ? t('standings.currentSeason') : t('standings.pastSeason')} ·{' '}
          {formatSeason(pastSeason ?? index.data?.season ?? 0)}
        </span>
        <div className={fstyles.tabs}>
          <FocusButton
            disabled={olderSeason === undefined}
            onPress={() => olderSeason !== undefined && setPastSeason(olderSeason)}
          >
            {t('standings.olderSeason')}
          </FocusButton>
          <FocusButton disabled={pastSeason === null} onPress={() => setPastSeason(newerSeason ?? null)}>
            {t('standings.newerSeason')}
          </FocusButton>
        </div>
      </div>
      <QueryView loading={index.loading} errorKey={index.errorKey} hasData={index.data !== null} retry={index.retry}>
        {index.data && <TableSelector index={index.data} tableId={tableId} onChange={setTableChoice} />}
        <QueryView
          loading={pastSeason === null ? current.loading || !tableId : past.loading}
          errorKey={pastSeason === null ? current.errorKey : past.errorKey}
          hasData={pastSeason === null ? current.data !== null : past.data !== null}
          retry={pastSeason === null ? current.retry : past.retry}
        >
          {rows.length === 0 ? (
            <p className={styles.dim}>{t('standings.empty')}</p>
          ) : (
            <>
              <div className={fstyles.tableHead}>
                {ours && (
                  <dl className={styles.figures} data-testid="standings-ours">
                    <div>
                      <dt>{ours.club.name}</dt>
                      <dd>{t('club.positionValue', { pos: ours.pos, points: ours.points })}</dd>
                    </div>
                    {ours.played > 0 &&
                      zoneGaps(rows).map((g) => (
                        <div key={g.zone}>
                          <dt>{t(`standings.gap.${g.zone}`)}</dt>
                          <dd>{g.points}</dd>
                        </div>
                      ))}
                  </dl>
                )}
                {zones.length > 0 && (
                  <div className={fstyles.legend}>
                    {zones.map((z) => (
                      <span key={z.zone} className={fstyles.zone} data-zone={z.zone}>
                        {t(`football.zone.${z.zone}`)} {z.from === z.to ? z.from : `${z.from}–${z.to}`}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <StandingsTable
                rows={rows}
                showForm={pastSeason === null}
                trendId={pastSeason === null && current.data ? `standings:${current.data.tableId}:${current.data.season}` : null}
              />
            </>
          )}
        </QueryView>
      </QueryView>
    </section>
  );
}
