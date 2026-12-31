import { useTranslation } from 'react-i18next';
import type { MatchView } from '@/sim/football/views';
import { ClubLink } from './common';
import styles from './football.module.css';

/** One fixture/result: home, score or kickoff, away. */
export function MatchRow({ match }: { match: MatchView }) {
  const { t } = useTranslation();
  const r = match.result;
  const note = r?.pens ? t('football.pens', { home: r.pens[0], away: r.pens[1] }) : r?.aet ? t('football.aet') : !r && match.evening ? t('football.evening') : null;
  return (
    <li
      className={`${styles.matchRow} ${match.involvesFollowed ? styles.matchRowFollowed : ''}`}
      data-testid="match-row"
      data-followed={match.involvesFollowed || undefined}
    >
      <span className={styles.home}>
        <ClubLink club={match.home} />
      </span>
      <span className={`${styles.score} ${r ? '' : styles.toPlay}`}>
        {r ? `${r.home} – ${r.away}` : match.kickoff}
        {note && <span className={styles.sub}>{note}</span>}
      </span>
      <span>
        <ClubLink club={match.away} />
      </span>
    </li>
  );
}
