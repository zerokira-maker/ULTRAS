import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addDays } from '@/core/date';
import type { WorkMatchView, WorkWeekView } from '@/sim/career/views';
import { Answer, expectAnswer } from '../components/Answer';
import { FocusButton } from '../components/FocusButton';
import { formatCurrency, formatShortDate, formatShortDateWithDay } from '../format';
import { FactWord, ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { useGameActions, useGameStore } from '../store/gameStore';
import { QueryView } from './football/common';
import { useLanguage } from './shared';
import { clock, weekBlocks } from './work/logic';
import styles from './screens.module.css';
import wstyles from './work/work.module.css';

const WEEK = 7;

/** His working week, hour by hour, with the matches of his club on it and the leave to ask for. */
export function WorkScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const today = snapshot?.date ?? '';
  // Weeks away from the present one.
  const [ahead, setAhead] = useState(0);
  const q = useSimQuery((c) => c.getWorkWeek(addDays(today, ahead * WEEK)), [snapshot, ahead]);
  const view = q.data;
  const monday = view?.days[0]?.date ?? '';
  const sunday = view?.days[WEEK - 1]?.date ?? '';

  return (
    <section className={styles.screen} aria-labelledby="work-title">
      <h1 id="work-title"><ScreenWord screen="work" label={t('work.title')} /></h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={view !== null} retry={q.retry}>
        {view && (
          <>
            <Facts view={view} />
            <section className={styles.panel} aria-label={t('work.calendar')}>
              <div className={wstyles.week}>
                <FocusButton focusKey="work-before" disabled={monday <= view.first} onPress={() => setAhead(ahead - 1)}>
                  {t('work.before')}
                </FocusButton>
                <strong aria-live="polite" data-testid="work-week">
                  {t('work.week', { from: formatShortDate(monday, language), to: formatShortDate(sunday, language) })}
                </strong>
                <FocusButton focusKey="work-after" disabled={monday >= view.last} onPress={() => setAhead(ahead + 1)}>
                  {t('work.after')}
                </FocusButton>
                {ahead !== 0 && (
                  <FocusButton focusKey="work-now" onPress={() => setAhead(0)}>
                    {t('work.now')}
                  </FocusButton>
                )}
              </div>
              <Calendar view={view} today={today} />
            </section>
            <section className={styles.panel} aria-labelledby="work-matches">
              <h2 id="work-matches"><FactWord topic="word.work.matches" label={t('work.matches')} /></h2>
              {view.matches.length === 0 && <p className={styles.dim}>{t('work.noMatches')}</p>}
              {view.matches.map((m) => (
                <MatchRow key={m.matchId} match={m} today={today} />
              ))}
            </section>
          </>
        )}
      </QueryView>
    </section>
  );
}

function Facts({ view }: { view: WorkWeekView }) {
  const { t } = useTranslation();
  const { limits, leaves } = view;
  return (
    <section className={styles.panel} aria-label={t('profile.occupation')} data-testid="work-facts">
      <strong>{t(`career.occupation.${view.occupation}`)}</strong>
      <p className={styles.dim}>{t(`work.hours.${view.occupation}`)}</p>
      {view.occupation !== 'unemployed' && (
        <p>
          <FactWord topic="word.work.standing" label={t('work.standing', { value: view.standing })} />
          {limits && <span className={styles.dim}> {t('work.limits', { ...limits })}</span>}
        </p>
      )}
      {leaves !== null && (
        <p>
          <FactWord topic="word.work.leaves" label={t('work.leaves', { count: leaves })} />
        </p>
      )}
    </section>
  );
}

function Calendar({ view, today }: { view: WorkWeekView; today: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { blocks, first } = weekBlocks(view);
  const count = 24 - first;
  const place = (from: number, to: number) => ({
    top: `calc(var(--hour) * ${from - first})`,
    height: `calc(var(--hour) * ${to - from} - 1px)`,
  });
  const label = (kind: 'work' | 'way' | 'match', match: number) => {
    const m = view.matches[match];
    if (kind === 'match' && m) return `${m.kickoff} ${m.opponentName}`;
    if (kind === 'way') return t(m?.home ? 'work.block.arrival' : 'work.block.journey');
    return t(view.occupation === 'student' ? 'work.block.lessons' : 'work.block.work');
  };
  return (
    <>
      <div className={wstyles.calendar} style={{ '--count': count } as React.CSSProperties} data-testid="work-calendar">
        <span />
        {view.days.map(({ date }) => (
          <span key={date} className={`${wstyles.head} ${date === today ? wstyles.today : ''}`}>
            {formatShortDateWithDay(date, language)}
          </span>
        ))}
        <div className={wstyles.hours} aria-hidden="true">
          {Array.from({ length: Math.ceil(count / 2) }, (_, i) => first + i * 2).map((h) => (
            <span key={h} style={{ top: `calc(var(--hour) * ${h - first})` }}>{clock(h)}</span>
          ))}
        </div>
        {view.days.map(({ date }, day) => (
          <div key={date} className={wstyles.day}>
            {blocks
              .filter((b) => b.day === day)
              .map((b) => (
                <div
                  key={`${b.kind}-${b.match}-${b.from}`}
                  className={`${wstyles.block} ${wstyles[b.kind]} ${b.clashes ? wstyles.clash : ''}`}
                  style={place(b.from, b.to)}
                  data-block={b.kind}
                  data-clash={b.clashes || undefined}
                >
                  {label(b.kind, b.match)}
                </div>
              ))}
          </div>
        ))}
      </div>
      <p className={wstyles.legend}>
        {(['work', 'match', 'way', 'clash'] as const).map((kind) => (
          <span key={kind}>
            <i className={`${wstyles.block} ${kind === 'clash' ? `${wstyles.match} ${wstyles.clash}` : wstyles[kind]}`} />
            {t(`work.legend.${kind}`)}
          </span>
        ))}
      </p>
    </>
  );
}

function MatchRow({ match: m, today }: { match: WorkMatchView; today: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { leave, end, back } = m.span;
  const where = t(m.home ? 'homeExt.vsHome' : 'homeExt.vsAway', { opponent: m.opponentName });
  const times = t(m.home ? 'work.timesHome' : 'work.timesAway', { leave: clock(leave), kickoff: m.kickoff, back: clock(m.home ? end : back) });
  return (
    <div className={wstyles.row} data-testid={`work-match-${m.matchId}`}>
      <div>
        <strong>{where}</strong>
        <div className={styles.dim}>
          {[formatShortDateWithDay(m.date, language), times, !m.played && t(m.attend ? 'homeExt.attending' : 'homeExt.skipping')]
            .filter(Boolean)
            .join(' · ')}
        </div>
      </div>
      {m.played ? <span className={styles.dim}>{t('work.played')}</span> : <Leave match={m} today={today} />}
    </div>
  );
}

/** What that match costs him at work: the button to ask for the leave, then the answer in its place. */
function Leave({ match: m, today }: { match: WorkMatchView; today: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const gender = useGameStore((s) => s.snapshot?.protagonist.gender ?? 'm');
  const { kind, lost } = m.commitment;
  const id = `leave-${m.matchId}`;
  if (kind === 'granted' || kind === 'denied')
    return <Answer id={id} yes={kind === 'granted'} title={t(`work.${kind}`)} text={t(`work.${kind}Why`)} />;
  if (kind !== 'ask')
    return <span className={styles.dim}>{t(`work.free.${kind}`, { me: gender, lost: formatCurrency(lost, language) })}</span>;
  if (today < m.opensOn) return <span className={styles.dim}>{t('work.early', { date: m.opensOn })}</span>;
  return (
    <div>
      <p className={styles.dim}>{t('work.ask')}</p>
      <FocusButton
        focusKey={`ask-${id}`}
        aria-disabled={busy || undefined}
        onPress={() => {
          if (busy) return;
          expectAnswer(id);
          void actions.dispatch({ type: 'askLeave', matchId: m.matchId });
        }}
      >
        {t('work.askButton')}
      </FocusButton>
    </div>
  );
}
