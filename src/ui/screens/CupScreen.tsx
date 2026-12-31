import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { Bracket } from './football/Bracket';
import { ClubLink, QueryView, Tabs } from './football/common';
import styles from './screens.module.css';

/** 'cup' or a league id whose playoff is shown. */
export function CupScreen() {
  const { t } = useTranslation();
  const date = useGameStore((s) => s.snapshot?.date);
  const [competition, setCompetition] = useState<string>('cup');
  const index = useSimQuery((c) => c.getCompetitions(), [date]);
  const cup = useSimQuery((c) => c.getCup(), [date]);
  const playoffLeague = competition === 'cup' ? null : competition;
  const playoff = useSimQuery(
    (c) => (playoffLeague ? c.getPlayoff(playoffLeague) : Promise.resolve(null)),
    [date, playoffLeague],
  );

  const options = [
    { value: 'cup', label: index.data?.cup.name ?? t('cup.title') },
    ...(index.data?.leagues
      .filter((l) => l.hasPlayoff)
      .map((l) => ({ value: l.id, label: t('cup.playoffOf', { league: l.name }) })) ?? []),
  ];

  return (
    <section className={styles.screen} aria-labelledby="cup-title">
      <h1 id="cup-title">
        <ScreenWord screen="cup" label={playoffLeague ? t('cup.playoffTitle') : (cup.data?.name ?? t('cup.title'))} />
      </h1>
      <Tabs label={t('cup.competition')} options={options} value={competition} onChange={setCompetition} />
      {playoffLeague === null ? (
        <QueryView loading={cup.loading} errorKey={cup.errorKey} hasData={cup.data !== null} retry={cup.retry}>
          {cup.data?.winner && (
            <div className={styles.notice}>
              {t('cup.winner')}: <ClubLink club={cup.data.winner} />
            </div>
          )}
          {cup.data && <Bracket rounds={cup.data.rounds} />}
        </QueryView>
      ) : (
        <QueryView
          loading={playoff.loading}
          errorKey={playoff.errorKey}
          hasData={!playoff.loading || playoff.data !== null}
          retry={playoff.retry}
        >
          {playoff.data ? (
            <>
              <p className={styles.dim}>
                {t('cup.seeds')}: {playoff.data.seeds.map((c, i) => `${i + 1}. ${c.name}`).join(' · ')}
              </p>
              {playoff.data.winners.length > 0 && (
                <div className={styles.notice}>
                  {t('cup.promoted')}: {playoff.data.winners.map((c) => c.name).join(', ')}
                </div>
              )}
              <Bracket rounds={playoff.data.rounds} />
            </>
          ) : (
            <p className={styles.dim}>{t('cup.playoffNotStarted')}</p>
          )}
        </QueryView>
      )}
    </section>
  );
}
