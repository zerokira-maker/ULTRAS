import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { getSimClient } from '../sim/simClient';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import { formatShortDate } from '../format';
import { forecastText, useLanguage, weatherText } from './shared';
import {
  PLAY_SPEEDS,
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
import { PitchView } from './match/PitchView';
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
      <div className={mstyles.meterHead}>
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

type Tab = 'chronicle' | 'tabellino' | 'stats';
const TABS: readonly Tab[] = ['chronicle', 'tabellino', 'stats'];

/**
 * Live or finished match, on one fixed screen: scoreboard, 2D pitch, support, chronicle and
 * curva commands each in its own box. Only the inside of a box scrolls.
 */
function MatchPlayer({
  initial,
  info,
  onFinished,
}: {
  initial: MatchChronicleView;
  /** Competition, date and kick-off. */
  info: string;
  onFinished: () => void;
}) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const matchId = initial.centre.matchId;
  const [centre, setCentre] = useState(initial.centre);
  const [pacing] = useState(initial.pacing);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('chronicle');
  /** A menu of the curva panel is open: the match waits, whatever the pause button says. */
  const [held, setHeld] = useState(false);
  const [tick, bump] = useReducer((n: number) => n + 1, 0);
  const latest = useRef(initial.centre);
  const fetching = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Keyboard and controller start from the pause button.
  useEffect(() => {
    if (initial.centre.live) void setFocus('match-pause');
  }, [initial.centre.live]);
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

  // Drive: after the pause owed to the last line, show the next queued one or ask for more events. Asking
  // only when they are due keeps the simulation on the minute on screen, where the curva actions land.
  useEffect(() => {
    if (state.paused || held || errorKey) return;
    const delay = nextDelay(state, pacing);
    if (state.queue.length > 0) {
      const id = window.setTimeout(() => dispatch({ type: state.speed === 'instant' ? 'drain' : 'next' }), delay);
      return () => window.clearTimeout(id);
    }
    if (!needsFetch(state) || fetching.current) return;
    // The in-flight fetch outlives speed/pause changes (only unmount cancels it), so it always ends with a bump().
    const fetchMore = async () => {
      fetching.current = true;
      try {
        const client = getSimClient();
        const res = await client.dispatch(
          state.speed === 'instant' ? { type: 'finishLiveMatch' } : { type: 'advanceLiveMatch', untilWeight: 1 },
        );
        // The match may have been finished elsewhere (Continue): read what is there.
        if (!res.result.ok && res.result.errorKey !== NO_LIVE_MATCH) throw new Error(res.result.errorKey);
        const view = await client.getMatchChronicle(matchId, state.lastSeq);
        if (!mounted.current || !view) return;
        latest.current = view.centre;
        dispatch({
          type: 'enqueue',
          lines: view.lines,
          lastSeq: view.lastSeq,
          finished: !view.centre.live,
          due: true,
        });
      } catch (err) {
        if (mounted.current) setErrorKey(errorKeyOf(err));
      } finally {
        fetching.current = false;
        if (mounted.current) bump();
      }
    };
    const id = window.setTimeout(() => void fetchMore(), delay);
    return () => window.clearTimeout(id);
  }, [state, held, errorKey, pacing, matchId, tick]);

  // Barometers and statistics move with the lines on screen, not before them.
  useEffect(() => {
    if (state.queue.length === 0) setCentre(latest.current);
  }, [state.queue.length, tick]);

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
        latest.current = view.centre;
        setCentre(view.centre);
        dispatch({ type: 'enqueue', lines: view.lines, lastSeq: view.lastSeq, finished: !view.centre.live });
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted.current) bump();
      });
  }, [matchId]);

  const clock = clockOf(state.shown);
  const { goals, cards } = tabellinoOf(state.shown);
  const done = isDone(state);
  const periodLabel = t(`liveMatch.period.${done ? 'FT' : clock.period}`);
  const lines = state.shown.slice().reverse();
  const nameOf = (name: string | null) => name ?? t('liveMatch.unnamed');
  const pens = done ? centre.pens : null;
  const speedOptions = PLAY_SPEEDS.map((s) => ({ value: s, label: t(`liveMatch.speedOption.${s}`) }));
  const simulateRest = useCallback(() => {
    dispatch({ type: 'setSpeed', speed: 'instant' });
    dispatch({ type: 'setPaused', paused: false });
  }, []);
  const ownEnergy = ownSide === 'home' ? centre.home.energy : centre.away.energy;
  const live = centre.live && !done;
  const panel = useSimQuery(
    (c) => c.getCurvaPanel(),
    [`${clock.minute}.${clock.added}.${state.shown.length}`, tick],
  ).data;
  const curva = live && panel?.available ? panel : null;
  const absent = live && panel?.closed ? 'closed' : live && panel?.banned ? 'banned' : null;

  const side = (which: 'home' | 'away', name: string) =>
    `${name}${ownSide === which ? ` (${t('liveMatch.yours')})` : ''}`;

  const chronicle =
    lines.length === 0 ? (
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
            <span className={mstyles.lineMinute}>{l.minute > 0 ? `${minuteText(l.minute, l.added)}'` : ''}</span>
            <span>{t(l.key, l.params)}</span>
          </li>
        ))}
      </ol>
    );

  const tabellino = (
    <div className={mstyles.columns}>
      <div>
        <h3>{t('liveMatch.goalsTitle')}</h3>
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
      </div>
      <div>
        <h3>{t('liveMatch.cardsTitle')}</h3>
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
    </div>
  );

  const stats = (
    <div className={mstyles.columns}>
      <StatRow
        label={t('liveMatch.stat.possession')}
        home={`${centre.home.stats.possession}%`}
        away={`${centre.away.stats.possession}%`}
      />
      {(['shots', 'onTarget', 'woodwork', 'corners', 'fouls', 'offsides', 'yellow', 'red'] as const).map((k) => (
        <StatRow key={k} label={t(`liveMatch.stat.${k}`)} home={centre.home.stats[k]} away={centre.away.stats[k]} />
      ))}
    </div>
  );

  return (
    <div className={mstyles.board}>
      <div className={mstyles.scoreboard}>
        <div className={mstyles.scoreLine} data-testid="scoreboard">
          <span className={mstyles.team}>{home.name}</span>
          <span className={mstyles.score}>
            {clock.score[0]} - {clock.score[1]}
          </span>
          <span className={mstyles.team}>{away.name}</span>
          <span className={`${mstyles.clock} ${styles.dim}`}>
            {!done && clock.minute > 0 && (
              <strong className={mstyles.minute}>
                {t('liveMatch.minute', { minute: minuteText(clock.minute, clock.added) })}
              </strong>
            )}
            {periodLabel}
            {pens ? ` · ${t('liveMatch.pens', { home: pens[0], away: pens[1] })}` : ''}
            {!done && centre.weather ? ` · ${weatherText(t, centre.weather)}` : ''}
            {done && centre.result?.aet && !pens ? ` · ${t('liveMatch.aet')}` : ''}
          </span>
        </div>
        {done ? (
          <span className={styles.dim}>{info}</span>
        ) : (
          <div className={mstyles.controls}>
            <FocusButton
              focusKey="match-pause"
              variant="primary"
              className={mstyles.pause}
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
      </div>
      {errorKey && (
        <p role="alert" className={styles.dim}>
          {t(errorKey)}
        </p>
      )}

      <div className={mstyles.layout}>
        <div className={mstyles.column}>
          <div className={`${styles.panel} ${mstyles.box} ${mstyles.grow}`}>
            {done ? (
              <>
                <h2>{t('liveMatch.tab.tabellino')}</h2>
                {tabellino}
                <h2>{t('liveMatch.statsTitle')}</h2>
                {stats}
              </>
            ) : (
              <PitchView
                shown={state.shown}
                home={home}
                away={away}
                followedSide={ownSide}
                running={!state.paused && !held && !errorKey}
                speed={state.speed === 'instant' ? 1 : Number(state.speed)}
              />
            )}
          </div>
          <div className={`${styles.panel} ${mstyles.box} ${mstyles.lower}`}>
            {done ? (
              <h2>{t('liveMatch.chronicleTitle')}</h2>
            ) : (
              <OptionGroup<Tab>
                label={t('liveMatch.tabs')}
                options={TABS.map((x) => ({ value: x, label: t(`liveMatch.tab.${x}`) }))}
                value={tab}
                onChange={setTab}
              />
            )}
            <div className={mstyles.scroll}>
              {done || tab === 'chronicle' ? chronicle : tab === 'tabellino' ? tabellino : stats}
            </div>
          </div>
        </div>

        <div className={mstyles.column}>
          <div className={`${styles.panel} ${mstyles.box}`} data-testid="support">
            <h2>{t('liveMatch.barometerTitle')}</h2>
            <Meter label={side('home', home.name)} value={centre.home.barometer} />
            <Meter label={side('away', away.name)} value={centre.away.barometer} />
            {live && !absent && ownEnergy !== null && <Meter label={t('liveMatch.energyLabel')} value={ownEnergy} />}
            {curva && <Meter label={t('liveMatch.tensionLabel')} value={curva.tension} />}
            {/* The line is always there: an away chant must not push the commands down. */}
            <p className={curva?.rivalChantActive ? mstyles.alert : styles.dim} role="status">
              {curva?.rivalChantActive
                ? t('matchday.panel.rivalChant')
                : t('liveMatch.support', {
                    home: Math.round(centre.home.support),
                    away: Math.round(centre.away.support),
                  })}
            </p>
            {centre.guestsOut && !absent && (
              <p className={styles.dim} data-testid="no-guests">
                {t('liveMatch.noGuests')}
              </p>
            )}
          </div>
          {done ? (
            <ReportsList currentId={matchId} />
          ) : (
            curva && <CurvaPanel view={curva} onActed={fetchActionLines} onMenu={setHeld} />
          )}
          {absent && (
            <div className={`${styles.panel} ${mstyles.box}`} data-testid="curva-closed">
              <h2>{t('matchday.panel.title')}</h2>
              <p>{t(`matchday.panel.${absent}`)}</p>
            </div>
          )}
        </div>
      </div>
    </div>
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
    <div className={`${styles.panel} ${mstyles.box} ${mstyles.grow}`}>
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
  if (view) {
    const { competition, date, kickoff, weather } = view.centre;
    return (
      <section className={mstyles.screen} aria-labelledby="match-title">
        <h1 id="match-title" className={mstyles.srOnly}>
          {t('liveMatch.title')}
        </h1>
        <MatchPlayer
          key={view.centre.matchId}
          initial={view}
          info={`${competition.name} · ${formatShortDate(date, language)} · ${kickoff}${weather ? ` · ${weatherText(t, weather)}` : ''}`}
          onFinished={reload}
        />
      </section>
    );
  }
  return (
    <section className={styles.screen} aria-labelledby="match-title">
      <div className={styles.header}>
        <h1 id="match-title">{t('liveMatch.title')}</h1>
      </div>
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
            <p data-testid="match-weather">{forecastText(t, plan.weather)}</p>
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

      <ReportsList currentId={null} />
    </section>
  );
}
