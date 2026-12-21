import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { getSimClient } from '../sim/simClient';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import { formatShortDate } from '../format';
import { useLanguage } from './shared';
import {
  SPEEDS,
  clockOf,
  initialPlayback,
  isDone,
  minuteText,
  needsFetch,
  nextDelay,
  playbackReducer,
  playsToday,
  tabellinoOf,
  type Speed,
} from './match/logic';
import { startPlay, startSimulate } from './match/actions';
import { CurvaPanel } from './match/CurvaPanel';
import styles from './screens.module.css';
import mstyles from './match/match.module.css';

const NO_LIVE_MATCH = 'error.football.live.noLiveMatch';

function errorKeyOf(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  return /^error\.[\w.]+$/.test(message) ? message : 'error.generic';
}

/** Today's followed match (plan), or null. */
function useTodayPlan() {
  const snapshot = useGameStore((s) => s.snapshot);
  const plans = useSimQuery((c) => c.getMatchPlans(1), [snapshot?.date]);
  const plan = plans.data?.[0];
  return playsToday(plan, snapshot?.date ?? '') ? (plan ?? null) : null;
}

function Meter({ label, value }: { label: string; value: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div>
      <div className={styles.row}>
        <span>{label}</span>
        <span>{v}</span>
      </div>
      <div
        className={mstyles.meter}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v}
      >
        <div className={mstyles.meterFill} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

function StatRow({ label, home, away }: { label: string; home: number | string; away: number | string }) {
  return (
    <div className={mstyles.statRow}>
      <span>{home}</span>
      <span className={styles.dim}>{label}</span>
      <span>{away}</span>
    </div>
  );
}

/** Live or finished match: pacing, chronicle, tabellino, barometers. */
function MatchPlayer({ initial, onFinished }: { initial: MatchChronicleView; onFinished: () => void }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const matchId = initial.centre.matchId;
  const [centre, setCentre] = useState(initial.centre);
  const [pacing] = useState(initial.pacing);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [tick, bump] = useReducer((n: number) => n + 1, 0);
  const fetching = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const finishedNotified = useRef(!initial.centre.live);
  const [state, dispatch] = useReducer(playbackReducer, undefined, () => ({
    ...initialPlayback(false),
    shown: initial.lines,
    lastSeq: initial.lastSeq,
    finished: !initial.centre.live,
  }));
  const home = centre.home.club;
  const away = centre.away.club;
  const ownSide = initial.followedSide;

  // Drive: show the next queued line after the pause owed to the previous one, or ask for more events.
  useEffect(() => {
    if (state.paused || errorKey) return;
    if (state.queue.length > 0) {
      const delay = nextDelay(state, pacing);
      const id = window.setTimeout(() => dispatch({ type: state.speed === 'instant' ? 'drain' : 'next' }), delay);
      return () => window.clearTimeout(id);
    }
    if (!needsFetch(state) || fetching.current) return;
    fetching.current = true;
    // The in-flight fetch outlives speed/pause changes (only unmount cancels it), so it always ends with a bump().
    void (async () => {
      try {
        const client = getSimClient();
        const res = await client.dispatch(
          state.speed === 'instant' ? { type: 'finishLiveMatch' } : { type: 'advanceLiveMatch', untilWeight: 1 },
        );
        // The match may have been finished elsewhere (Continue): read what is there.
        if (!res.result.ok && res.result.errorKey !== NO_LIVE_MATCH) throw new Error(res.result.errorKey);
        const view = await client.getMatchChronicle(matchId, state.lastSeq);
        if (!mounted.current || !view) return;
        setCentre(view.centre);
        dispatch({ type: 'enqueue', lines: view.lines, lastSeq: view.lastSeq, finished: !view.centre.live });
      } catch (err) {
        if (mounted.current) setErrorKey(errorKeyOf(err));
      } finally {
        fetching.current = false;
        if (mounted.current) bump();
      }
    })();
  }, [state, errorKey, pacing, matchId, tick]);

  useEffect(() => {
    if (isDone(state) && !finishedNotified.current) {
      finishedNotified.current = true;
      void actions.refresh();
      onFinished();
    }
  }, [state, actions, onFinished]);

  const stateRef = useRef(state);
  stateRef.current = state;
  // After a curva action: fetch the lines it produced (no minute is simulated), also while paused.
  const fetchActionLines = useCallback(() => {
    void getSimClient()
      .getMatchChronicle(matchId, stateRef.current.lastSeq)
      .then((view) => {
        if (!mounted.current || !view) return;
        setCentre(view.centre);
        dispatch({ type: 'enqueue', lines: view.lines, lastSeq: view.lastSeq, finished: !view.centre.live });
      })
      .catch(() => undefined);
  }, [matchId]);

  const clock = clockOf(state.shown);
  const { goals, cards } = tabellinoOf(state.shown);
  const done = isDone(state);
  const periodLabel = t(`liveMatch.period.${done ? 'FT' : clock.period}`);
  const lines = state.shown.slice().reverse();
  const nameOf = (name: string | null) => name ?? t('liveMatch.unnamed');
  const pens = done ? centre.pens : null;
  const speedOptions = SPEEDS.map((s) => ({ value: s, label: t(`liveMatch.speedOption.${s}`) }));
  const simulateRest = useCallback(() => {
    dispatch({ type: 'setSpeed', speed: 'instant' });
    dispatch({ type: 'setPaused', paused: false });
  }, []);
  const ownEnergy = ownSide === 'home' ? centre.home.energy : centre.away.energy;

  return (
    <>
      <div className={mstyles.scoreboard} data-testid="scoreboard">
        <span className={mstyles.team}>{home.name}</span>
        <span className={mstyles.score}>
          {clock.score[0]} - {clock.score[1]}
        </span>
        <span className={`${mstyles.team} ${mstyles.teamAway}`}>{away.name}</span>
        <span className={mstyles.clock}>
          {periodLabel}
          {!done && clock.minute > 0 ? ` · ${t('liveMatch.minute', { minute: minuteText(clock.minute, clock.added) })}` : ''}
          {pens ? ` · ${t('liveMatch.pens', { home: pens[0], away: pens[1] })}` : ''}
          {done && centre.result?.aet && !pens ? ` · ${t('liveMatch.aet')}` : ''}
        </span>
      </div>

      {!done && (
        <div className={mstyles.controls}>
          <FocusButton
            variant="primary"
            onPress={() => dispatch({ type: 'setPaused', paused: !state.paused })}
            aria-pressed={state.paused}
          >
            {state.paused ? t('liveMatch.resume') : t('liveMatch.pause')}
          </FocusButton>
          <OptionGroup<Speed>
            label={t('liveMatch.speed')}
            options={speedOptions}
            value={state.speed}
            onChange={(speed) => dispatch({ type: 'setSpeed', speed })}
          />
          <FocusButton onPress={simulateRest}>{t('liveMatch.simulateRest')}</FocusButton>
        </div>
      )}
      {errorKey && (
        <p role="alert" className={styles.dim}>
          {t(errorKey)}
        </p>
      )}

      <div className={mstyles.layout}>
        <div className={styles.panel}>
          <h2>{t('liveMatch.chronicleTitle')}</h2>
          {lines.length === 0 ? (
            <p className={styles.dim}>{t('liveMatch.chronicleEmpty')}</p>
          ) : (
            <ol className={mstyles.chronicle} aria-live="polite" aria-relevant="additions" data-testid="chronicle">
              {lines.map((l) => (
                <li
                  key={l.id}
                  className={[
                    mstyles.line,
                    l.kind === 'colour' ? mstyles.colour : '',
                    l.weight === 0 ? mstyles.w0 : l.weight === 2 ? mstyles.w2 : l.weight === 3 ? mstyles.w3 : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span className={mstyles.lineMinute}>
                    {l.minute > 0 ? `${minuteText(l.minute, l.added)}'` : ''}
                  </span>
                  <span>{t(l.key, l.params)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className={mstyles.side}>
          <div className={styles.panel}>
            <h2>{t('liveMatch.barometerTitle')}</h2>
            <Meter
              label={`${home.name}${ownSide === 'home' ? ` (${t('liveMatch.yours')})` : ''}`}
              value={centre.home.barometer}
            />
            <Meter
              label={`${away.name}${ownSide === 'away' ? ` (${t('liveMatch.yours')})` : ''}`}
              value={centre.away.barometer}
            />
            <p className={styles.dim}>
              {t('liveMatch.support', { home: Math.round(centre.home.support), away: Math.round(centre.away.support) })}
            </p>
            {centre.live && ownEnergy !== null && (
              <p className={styles.dim}>{t('liveMatch.energy', { value: Math.round(ownEnergy) })}</p>
            )}
          </div>

          {centre.live && (
            <CurvaPanel refreshKey={`${clock.minute}.${clock.added}.${state.shown.length}`} onActed={fetchActionLines} />
          )}

          <div className={styles.panel}>
            <h2>{t('liveMatch.goalsTitle')}</h2>
            {goals.length === 0 ? (
              <p className={styles.dim}>{t('liveMatch.noGoals')}</p>
            ) : (
              <ul className={styles.list} data-testid="goals">
                {goals.map((g, i) => (
                  <li key={i}>
                    {g.side === 'home' ? home.shortName : away.shortName} · {minuteText(g.minute, g.added)}&apos; ·{' '}
                    {nameOf(g.name)}
                    {g.penalty ? ` ${t('liveMatch.penaltyTag')}` : ''}
                    {g.ownGoal ? ` ${t('liveMatch.ownGoalTag')}` : ''}
                  </li>
                ))}
              </ul>
            )}
            <h2>{t('liveMatch.cardsTitle')}</h2>
            {cards.length === 0 ? (
              <p className={styles.dim}>{t('liveMatch.noCards')}</p>
            ) : (
              <ul className={styles.list} data-testid="cards">
                {cards.map((c, i) => (
                  <li key={i}>
                    {c.side === 'home' ? home.shortName : away.shortName} · {minuteText(c.minute, c.added)}&apos; ·{' '}
                    {nameOf(c.name)} · {t(`liveMatch.card.${c.color}`)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={styles.panel}>
            <h2>{t('liveMatch.statsTitle')}</h2>
            <StatRow
              label={t('liveMatch.stat.possession')}
              home={`${centre.home.stats.possession}%`}
              away={`${centre.away.stats.possession}%`}
            />
            {(['shots', 'onTarget', 'woodwork', 'corners', 'fouls', 'offsides', 'yellow', 'red'] as const).map((k) => (
              <StatRow key={k} label={t(`liveMatch.stat.${k}`)} home={centre.home.stats[k]} away={centre.away.stats[k]} />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function ReportsList({ currentId }: { currentId: string | null }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const reports = useSimQuery((c) => c.listMatchReports(), [snapshot?.date, currentId]);
  const clubs = useSimQuery((c) => c.listClubs(), []);
  const open = useUiStore((s) => s.matchId);
  const name = (id: string) => clubs.data?.find((c) => c.id === id)?.name ?? id;
  const list = reports.data ?? [];
  return (
    <div className={styles.panel}>
      <h2>{t('liveMatch.reportsTitle')}</h2>
      {list.length === 0 ? (
        <p className={styles.dim}>{t('liveMatch.reportsEmpty')}</p>
      ) : (
        <ul className={styles.list} data-testid="reports">
          {list.map((r) => (
            <li key={r.matchId} className={mstyles.reportRow}>
              <span>
                {formatShortDate(r.date, language)} · {name(r.homeId)} {r.result.home}-{r.result.away} {name(r.awayId)}
                <span className={styles.dim}>
                  {' '}
                  · {t(r.played ? 'liveMatch.reportPlayed' : 'liveMatch.reportSimulated')}
                </span>
              </span>
              <FocusButton selected={open === r.matchId} onPress={() => uiStore.getState().openMatch(r.matchId)}>
                {t('liveMatch.openReport')}
              </FocusButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MatchScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const snapshot = useGameStore((s) => s.snapshot);
  const matchId = useUiStore((s) => s.matchId);
  const [version, setVersion] = useState(0);
  const plan = useTodayPlan();
  const chronicle = useSimQuery((c) => c.getMatchChronicle(matchId ?? undefined), [matchId, snapshot?.date, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const [actionError, setActionError] = useState<string | null>(null);
  const run = (action: typeof startPlay, matchId: string) =>
    void action(actions, matchId).then((err) => {
      setActionError(err);
      if (!err) reload();
    });

  const view = chronicle.data;
  return (
    <section className={styles.screen} aria-labelledby="match-title">
      <div className={styles.header}>
        <h1 id="match-title">{t('liveMatch.title')}</h1>
        {view && (
          <span className={styles.dim}>
            {view.centre.competition.name} · {formatShortDate(view.centre.date, language)} · {view.centre.kickoff}
          </span>
        )}
      </div>

      {view ? (
        <MatchPlayer key={view.centre.matchId} initial={view} onFinished={reload} />
      ) : (
        <div className={styles.panel}>
          {plan ? (
            <>
              <h2>{t('liveMatch.todayTitle')}</h2>
              <p>
                {plan.home
                  ? t('homeExt.vsHome', { opponent: plan.opponentName })
                  : t('homeExt.vsAway', { opponent: plan.opponentName })}{' '}
                · {plan.kickoff}
              </p>
              <div className={styles.actions}>
                <FocusButton
                  variant="primary"
                  disabled={busy}
                  onPress={() => run(startPlay, plan.matchId)}
                >
                  {t('liveMatch.play')}
                </FocusButton>
                <FocusButton
                  disabled={busy}
                  onPress={() => run(startSimulate, plan.matchId)}
                >
                  {t('liveMatch.simulate')}
                </FocusButton>
              </div>
              {actionError && <p role="alert">{t(actionError)}</p>}
            </>
          ) : (
            <p className={styles.dim}>{chronicle.errorKey ? t(chronicle.errorKey) : t('liveMatch.noMatch')}</p>
          )}
        </div>
      )}

      <ReportsList currentId={view?.centre.matchId ?? null} />
    </section>
  );
}
