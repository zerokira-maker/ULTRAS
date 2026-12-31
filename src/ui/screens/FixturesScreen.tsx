import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { TableBox } from '../components/Table';
import { MatchDayActions } from './MatchDayActions';
import { formatShortDateWithDay } from '../format';
import { ClubLink, OutcomeChip, QueryView, Tabs, roundText, scoreText } from './football/common';
import { nextMatchId, outcomeFor } from './football/logic';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import fstyles from './football/football.module.css';

type Filter = 'all' | 'played' | 'upcoming';

export function FixturesScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const date = snapshot?.date;
  const followedId = snapshot?.followedClub.id ?? '';
  const [filter, setFilter] = useState<Filter>('all');
  const fixtures = useSimQuery((c) => c.getClubFixtures(), [date]);
  const list = (fixtures.data ?? []).filter((m) =>
    filter === 'all' ? true : filter === 'played' ? m.result !== null : m.result === null,
  );
  const nextId = nextMatchId(fixtures.data ?? []);

  return (
    <section className={styles.screen} aria-labelledby="fixtures-title">
      <h1 id="fixtures-title"><ScreenWord screen="fixtures" label={t('fixtures.title')} /></h1>
      <Tabs
        label={t('fixtures.filter')}
        value={filter}
        onChange={setFilter}
        options={(['all', 'played', 'upcoming'] as const).map((f) => ({
          value: f,
          label: t(`fixtures.filterOption.${f}`),
        }))}
      />
      <QueryView loading={fixtures.loading} errorKey={fixtures.errorKey} hasData={fixtures.data !== null} retry={fixtures.retry}>
        <TableBox>
          <table className={fstyles.dense} data-testid="fixtures-table">
            <thead>
              <tr>
                <th scope="col" className={fstyles.left}>{t('fixtures.column.date')}</th>
                <th scope="col" className={fstyles.left}>
                  {t('fixtures.column.competition')}
                </th>
                <th scope="col" className={fstyles.left}>
                  {t('fixtures.column.opponent')}
                </th>
                <th scope="col" className={fstyles.left}>{t('fixtures.column.venue')}</th>
                <th scope="col">{t('fixtures.column.result')}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((m) => {
                const home = m.home.id === followedId;
                const opponent = home ? m.away : m.home;
                const outcome = m.result ? outcomeFor(followedId, m.home.id, m.result) : null;
                return (
                  <tr key={m.id} className={m.id === nextId ? fstyles.next : undefined} data-next={m.id === nextId || undefined}>
                    <td className={fstyles.left}>
                      {formatShortDateWithDay(m.date, language)}
                      {m.id === nextId && <span className={fstyles.nextMark}>{t('fixtures.next')}</span>}
                    </td>
                    <td className={fstyles.left}>
                      {m.competition.shortName} · {roundText(t, m.round)}
                    </td>
                    <td className={fstyles.left}>
                      <ClubLink club={opponent} />
                    </td>
                    <td className={fstyles.left}>
                      <span className={`${fstyles.venue} ${home && !m.neutral ? fstyles.venueHome : ''}`}>
                        {m.neutral ? t('fixtures.neutral') : home ? t('fixtures.home') : t('fixtures.away')}
                      </span>
                    </td>
                    <td>
                      {outcome ? (
                        <span className={fstyles.outcome}>
                          {scoreText(t, m)}
                          <OutcomeChip outcome={outcome} />
                        </span>
                      ) : m.date === date ? (
                        <div className={styles.actions}>
                          <MatchDayActions matchId={m.id} />
                        </div>
                      ) : (
                        <span className={styles.dim}>{m.kickoff}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableBox>
        {list.length === 0 && <p className={styles.dim}>{t('fixtures.empty')}</p>}
      </QueryView>
    </section>
  );
}
