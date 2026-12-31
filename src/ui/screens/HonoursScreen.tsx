import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { TableBox } from '../components/Table';
import { formatSeason } from '../format';
import { ScreenWord } from '../guide/Words';
import { ClubLink, ClubNames, QueryView } from './football/common';
import styles from './screens.module.css';
import fstyles from './football/football.module.css';

export function HonoursScreen() {
  const { t } = useTranslation();
  const date = useGameStore((s) => s.snapshot?.date);
  const honours = useSimQuery((c) => c.getHonours(), [date]);
  const data = honours.data;
  const ownId = useGameStore((s) => s.snapshot?.followedClub.id ?? '');
  const mark = (id: string | undefined) => (id === ownId ? fstyles.ours : undefined);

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
                      {league.seasons.some((s) => s.promoted.length > 0) && (
                        <th scope="col" className={fstyles.left}>
                          {t('honours.promoted')}
                        </th>
                      )}
                      {league.seasons.some((s) => s.relegated.length > 0) && (
                        <th scope="col" className={fstyles.left}>
                          {t('honours.relegated')}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {league.seasons.map((s) => (
                      <tr key={s.season}>
                        <td>{formatSeason(s.season)}</td>
                        <td className={`${fstyles.left} ${fstyles.champion}`}>
                          {s.champions.map((c) => (
                            <div key={c.club.id} className={mark(c.club.id)}>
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
                        {league.seasons.some((x) => x.promoted.length > 0) && (
                          <td className={`${fstyles.left} ${fstyles.wrap}`}>
                            <ClubNames clubs={s.promoted} ownId={ownId} />
                          </td>
                        )}
                        {league.seasons.some((x) => x.relegated.length > 0) && (
                          <td className={`${fstyles.left} ${fstyles.wrap}`}>
                            <ClubNames clubs={s.relegated} ownId={ownId} />
                          </td>
                        )}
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
                      <td className={`${fstyles.left} ${fstyles.champion}`}>
                        <div className={mark(c.winner?.id)}>{c.winner && <ClubLink club={c.winner} />}</div>
                      </td>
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
