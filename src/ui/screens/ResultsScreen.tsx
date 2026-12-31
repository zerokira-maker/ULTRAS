import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { formatDate } from '../format';
import { QueryView, TableSelector } from './football/common';
import { MatchRow } from './football/MatchRow';
import { groupByDate, stepRound } from './football/logic';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import fstyles from './football/football.module.css';

export function ResultsScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const date = useGameStore((s) => s.snapshot?.date);
  const [tableChoice, setTableChoice] = useState<string | null>(null);
  /** null = default round (latest played). Reset when the table changes. */
  const [roundChoice, setRoundChoice] = useState<number | null>(null);

  const index = useSimQuery((c) => c.getCompetitions(), [date]);
  const tableId = tableChoice ?? index.data?.followedTableId ?? '';
  const round = useSimQuery(
    (c) =>
      tableId ? c.getRound(tableId, roundChoice ?? undefined) : Promise.reject(new Error('error.generic')),
    [date, tableId, roundChoice],
  );
  const view = round.data;
  const days = groupByDate(view?.matches ?? []);
  const go = (step: 1 | -1) => {
    if (view) setRoundChoice(stepRound(view.round, step, view.totalRounds));
  };

  return (
    <section className={styles.screen} aria-labelledby="results-title">
      <h1 id="results-title"><ScreenWord screen="results" label={t('results.title')} /></h1>
      <QueryView loading={index.loading} errorKey={index.errorKey} hasData={index.data !== null} retry={index.retry}>
        {index.data && (
          <TableSelector
            index={index.data}
            tableId={tableId}
            onChange={(id) => {
              setTableChoice(id);
              setRoundChoice(null);
            }}
          />
        )}
        <QueryView loading={round.loading} errorKey={round.errorKey} hasData={view !== null} retry={round.retry}>
          {view && (
            <>
              <div className={fstyles.tabs}>
                <FocusButton disabled={view.round <= 1} onPress={() => go(-1)}>
                  {t('results.previous')}
                </FocusButton>
                <strong data-testid="round-label" aria-live="polite">
                  {t('football.round.matchday', { n: view.round })} ·{' '}
                  {t('results.of', { total: view.totalRounds })}
                </strong>
                <FocusButton disabled={view.round >= view.totalRounds} onPress={() => go(1)}>
                  {t('results.next')}
                </FocusButton>
                <FocusButton onPress={() => setRoundChoice(null)}>{t('results.latest')}</FocusButton>
                {days.length === 1 && <span className={styles.dim}>{formatDate(view.date, language)}</span>}
              </div>
              {days.map((day) => (
                <div key={day.date} className={fstyles.day}>
                  {days.length > 1 && <h2>{formatDate(day.date, language)}</h2>}
                  <ul className={fstyles.matches}>
                    {day.matches.map((m) => (
                      <MatchRow key={m.id} match={m} />
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </QueryView>
      </QueryView>
    </section>
  );
}
