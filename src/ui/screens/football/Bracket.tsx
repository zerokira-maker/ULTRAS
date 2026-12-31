import { useTranslation } from 'react-i18next';
import type { ClubRef, KnockoutRoundView, MatchView } from '@/sim/football/views';
import { formatShortDate } from '../../format';
import { useLanguage } from '../shared';
import { ClubLink, roundText } from './common';
import styles from './football.module.css';
import screenStyles from '../screens.module.css';

function TeamLine({ club, goals, won }: { club: ClubRef; goals: number | null; won: boolean }) {
  return (
    <div className={`${styles.cardTeam} ${won ? styles.winner : ''}`}>
      <ClubLink club={club} />
      <span>{goals ?? ''}</span>
    </div>
  );
}

function MatchCard({ match }: { match: MatchView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const r = match.result;
  const winnerId = r?.winnerId ?? null;
  return (
    <li
      className={`${styles.card} ${match.involvesFollowed ? styles.cardFollowed : ''}`}
      data-testid="bracket-match"
    >
      <TeamLine club={match.home} goals={r?.home ?? null} won={winnerId === match.home.id} />
      <TeamLine club={match.away} goals={r?.away ?? null} won={winnerId === match.away.id} />
      <span className={styles.sub}>
        {formatShortDate(match.date, language)} · {match.kickoff}
        {r?.pens
          ? ` · ${t('football.pens', { home: r.pens[0], away: r.pens[1] })}`
          : r?.aet
            ? ` · ${t('football.aet')}`
            : ''}
      </span>
    </li>
  );
}

/** Knockout rounds as sections with match cards (cup and playoffs). */
export function Bracket({ rounds }: { rounds: readonly KnockoutRoundView[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <div className={styles.rounds}>
      {rounds.map((round) => (
        <section key={round.key} aria-label={roundText(t, round.label)} data-testid="bracket-round">
          <h2>
            {roundText(t, round.label)}{' '}
            <span className={screenStyles.dim}>· {formatShortDate(round.date, language)}</span>
          </h2>
          {!round.drawn && <p className={screenStyles.dim}>{t('cup.notDrawn')}</p>}
          {round.byes.length > 0 && (
            <p className={screenStyles.dim}>
              {t('cup.byes')}: {round.byes.map((c) => c.name).join(', ')}
            </p>
          )}
          <ul className={styles.bracket}>
            {/* Ours first: it is the one looked for. */}
            {[...round.matches].sort((a, b) => Number(b.involvesFollowed) - Number(a.involvesFollowed)).map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
