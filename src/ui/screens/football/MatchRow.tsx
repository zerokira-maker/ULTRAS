import { useTranslation } from 'react-i18next';
import type { MatchView } from '@/sim/football/views';
import { formatShortDate } from '../../format';
import { useLanguage } from '../shared';
import { ClubLink, scoreText } from './common';
import styles from './football.module.css';

/** One fixture/result line: date, home, score or kickoff, away. */
export function MatchRow({ match }: { match: MatchView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <li
      className={`${styles.matchRow} ${match.involvesFollowed ? styles.matchRowFollowed : ''}`}
      data-testid="match-row"
      data-followed={match.involvesFollowed || undefined}
    >
      <span className={styles.sub}>{formatShortDate(match.date, language)}</span>
      <span className={styles.home}>
        <ClubLink club={match.home} />
      </span>
      <span className={styles.score}>{scoreText(t, match)}</span>
      <span>
        <ClubLink club={match.away} />
      </span>
      <span className={styles.sub}>{match.result ? '' : match.evening ? t('football.evening') : ''}</span>
    </li>
  );
}
