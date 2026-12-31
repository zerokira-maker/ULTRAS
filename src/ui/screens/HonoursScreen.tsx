import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { TableBox } from '../components/Table';
import { formatSeason } from '../format';
import { ScreenWord } from '../guide/Words';
import { ClubLink, QueryView } from './football/common';
import styles from './screens.module.css';
import fstyles from './football/football.module.css';

export function HonoursScreen() {
  const { t } = useTranslation();
  const date = useGameStore((s) => s.snapshot?.date);
  const honours = useSimQuery((c) => c.getHonours(), [date]);
  const data = honours.data;

  return (
    <section className={styles.screen} aria-labelledby="honours-title">
      <h1 id="honours-title"><ScreenWord screen="honours" label={t('honours.title')} /></h1>
      <QueryView loading={honours.loading} errorKey={honours.errorKey} hasData={data !== null} retry={honours.retry}>
        {data && data.cup.length === 0 && <p className={styles.dim}>{t('honours.empty')}</p>}
        {data?.leagues.map((league) =>
          league.seasons.length === 0 ? null : (
            <div key={league.leagueId} className={styles.panel}>
              <h2>{league.name}</h2>
              <TableBox>
                <table className={fstyles.dense}>
                  <thead>
                    <tr>
                      <th scope="col">{t('honours.season')}</th>
                      <th scope="col" className={fstyles.left}>
                        {t('honours.champions')}
                      </th>
                      <th scope="col" className={fstyles.left}>
                        {t('honours.promoted')}
                      </th>
                      <th scope="col" className={fstyles.left}>
                        {t('honours.relegated')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {league.seasons.map((s) => (
                      <tr key={s.season}>
                        <td>{formatSeason(s.season)}</td>
                        <td className={fstyles.left}>
                          {s.champions.map((c) => (
                            <div key={c.club.id}>
                              <ClubLink club={c.club} />
                              {c.poolLabel && (
                                <span className={styles.dim}>
                                  {' '}
                                  ({t('league.pool', { label: c.poolLabel })})
                                </span>
                              )}
                            </div>
                          ))}
                        </td>
                        <td className={fstyles.left}>{s.promoted.map((c) => c.name).join(', ')}</td>
                        <td className={fstyles.left}>{s.relegated.map((c) => c.name).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableBox>
            </div>
          ),
        )}
        {data && data.cup.length > 0 && (
          <div className={styles.panel}>
            <h2>{t('honours.cup')}</h2>
            <TableBox>
              <table className={fstyles.dense}>
                <thead>
                  <tr>
                    <th scope="col">{t('honours.season')}</th>
                    <th scope="col" className={fstyles.left}>
                      {t('honours.winner')}
                    </th>
                    <th scope="col" className={fstyles.left}>
                      {t('honours.runnerUp')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.cup.map((c) => (
                    <tr key={c.season}>
                      <td>{formatSeason(c.season)}</td>
                      <td className={fstyles.left}>{c.winner && <ClubLink club={c.winner} />}</td>
                      <td className={fstyles.left}>{c.runnerUp && <ClubLink club={c.runnerUp} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableBox>
          </div>
        )}
      </QueryView>
    </section>
  );
}
