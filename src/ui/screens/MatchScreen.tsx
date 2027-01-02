import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { ChronicleLine } from '@/sim/football/chronicle';
import type { CurvaPanelView } from '@/sim/support/views';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import type { LivePeriod } from '@/sim/football/liveTypes';
import type { ClubRef } from '@/sim/football/views';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { useMotionReduced } from '../motion';
import { usePrefs, type EffectLevel } from '../prefs';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import { formatShortDate } from '../format';
import { forecastText, useLanguage, weatherText } from './shared';
import football from '@/data/balance/football.json';
import { PRESENTATION } from '@/data/presentation';
import { PLAY_SPEEDS, clockOf, isDone, minuteText, playsToday, tabellinoOf, type Restart, type Speed } from './match/logic';
import { startPlay, startSimulate } from './match/actions';
import { ToFinale, useHeld } from './MatchDayActions';
import type { Topic } from '../guide/rules';
import { FactWord, ScreenWord } from '../guide/Words';
import { CurvaPanel, LastAction } from './match/CurvaPanel';
import { TvPanel } from './match/TvPanel';
import { lossMinutes } from './match/tvSignal';
import { PitchView } from './match/PitchView';
import { useMatchPlayback } from './match/useMatchPlayback';
import { toggleSound, useMatchSound } from './match/useMatchSound';
import styles from './screens.module.css';
import mstyles from './match/match.module.css';
import { ClubCrest, clubColors } from '../art/ClubCrest';
import { Icon } from '../art/icons';
import { lineIcon } from '../art/iconMap';

/** The inertia is put in words from here on (percent). */
const FELT = Math.round(football.liveMatch.flow.spellOver * 100);

/** Share of flash, shake and particles for each choice in the settings. */
const EFFECTS: Record<EffectLevel, number> = { full: 1, reduced: PRESENTATION.stage.effects.reduced, none: 0 };

/** Today's followed match (plan), or null. */
function useTodayPlan() {
  const snapshot = useGameStore((s) => s.snapshot);
  const plans = useSimQuery((c) => c.getMatchPlans(1), [snapshot?.date]);
  const plan = plans.data?.[0];
  return playsToday(plan, snapshot?.date ?? '') ? (plan ?? null) : null;
}

function Meter({ label, value, topic, word }: { label: string; value: number; topic?: Topic; word?: string | undefined }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div>
      <div className={mstyles.meterHead}>
        <span>{topic ? <FactWord topic={topic} label={label} /> : label}</span>
        <span>{word ? `${word} · ${v}` : v}</span>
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

function StatRow({ label, home, away, topic }: { label: string; home: number | string; away: number | string; topic?: Topic }) {
  return (
    <div className={mstyles.statRow}>
      <span>{home}</span>
      <span className={styles.dim}>{topic ? <FactWord topic={topic} label={label} /> : label}</span>
      <span>{away}</span>
    </div>
  );
}

/** What stands out from the rest of the chronicle: goals, cards, penalties, changes and injuries have a tag. */
function tagOf(line: ChronicleLine): string | null {
  if (line.sub === 0 && line.tab) return line.tab.type === 'card' ? line.tab.color : line.tab.type;
  return line.eventKind === 'penaltyAwarded' ? 'penalty' : null;
}

/** Who has the match in hand: a bar that grows from the middle towards the goal under pressure. */
function Flow({ flow, home, away }: { flow: number; home: string; away: string }) {
  const { t } = useTranslation();
  const size = Math.round(Math.abs(flow) * 100);
  const felt = size >= FELT;
  const text = felt ? t('liveMatch.flowNow.own', { team: flow > 0 ? home : away }) : t('liveMatch.flowNow.level');
  return (
    <div className={mstyles.flow} data-testid="flow">
      <FactWord topic="stat.flow" label={t('liveMatch.flowLabel')} />
      <div className={mstyles.flowBar} role="img" aria-label={text}>
        <div className={mstyles.flowFill} style={{ width: `${size / 2}%`, [flow > 0 ? 'left' : 'right']: '50%' }} />
      </div>
      <span className={felt ? mstyles.flowText : styles.dim} aria-hidden="true">
        {text}
      </span>
    </div>
  );
}

/** One line of the chronicle: drawn once, however many come after it. */
const Line = memo(function Line({ line }: { line: ChronicleLine }) {
  const { t } = useTranslation();
  const tag = tagOf(line);
  const icon = lineIcon(tag, line.family);
  return (
    <li
      className={[
        mstyles.line,
        line.kind === 'colour' ? mstyles.colour : '',
        tag === 'goal' ? mstyles.goalLine : '',
        line.weight === 0 ? mstyles.w0 : line.weight === 2 ? mstyles.w2 : line.weight === 3 ? mstyles.w3 : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className={mstyles.lineMinute}>{line.minute > 0 ? `${minuteText(line.minute, line.added)}'` : ''}</span>
      <span className={`${mstyles.lineIcon} ${tag ? (mstyles[`icon_${tag}`] ?? '') : ''}`}>{icon && <Icon name={icon} size={18} />}</span>
      <span>
        {tag && <strong className={`${mstyles.tag} ${mstyles[`tag_${tag}`] ?? ''}`}>{t(`liveMatch.tag.${tag}`)}</strong>}
        {t(line.key, line.params)}
      </span>
    </li>
  );
});

/** The colours of the two teams, for the band along the scoreboard. */
const teamBand = (home: string, away: string): CSSProperties => {
  const [h1, h2] = clubColors(home);
  const [a1, a2] = clubColors(away);
  return { '--h1': h1, '--h2': h2, '--a1': a1, '--a2': a2 } as CSSProperties;
};

/** Full name, or the short one where the row is narrow. */
function TeamName({ club }: { club: ClubRef }) {
  return (
    <span className={mstyles.team}>
      <span className={mstyles.long}>{club.name}</span>
      <abbr className={mstyles.short} title={club.name}>
        {club.shortName}
      </abbr>
    </span>
  );
}

/** What the scoreboard says while the match waits. */
const BREAK: Record<Restart, LivePeriod> = { H2: 'HT', ET1: 'ETB', PENS: 'PENS' };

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
  const prefs = usePrefs((s) => s);
  const textOnly = prefs.matchView === 'text';
  const [tab, setTab] = useState<Tab>(textOnly ? 'tabellino' : 'chronicle');
  /** A menu of the curva panel is open: the match waits, whatever the pause button says. */
  const [held, setHeld] = useState(false);
  const stage = useSimQuery((c) => c.getMatchStage(matchId), [matchId]);
  const still = useMotionReduced();
  /** The television has lost the signal, until he hits it. */
  const [lost, setLost] = useState(false);
  const playback = useMatchPlayback(initial, stage.data ?? (stage.loading ? null : false), held, {
    view: prefs.matchView,
    still,
    effects: EFFECTS[prefs.effects],
    speed: prefs.matchSpeed,
    // Nothing stops for a shot nobody can see.
    shots: lost ? 'never' : prefs.shotView,
  });
  const { state, apply, centre, errorKey, restart, fetchActionLines } = playback;
  useMatchSound(playback);
  // Keyboard and controller start from the pause button.
  useEffect(() => {
    if (initial.centre.live) void setFocus('match-pause');
  }, [initial.centre.live]);
  // At a break the same button starts what comes next, and the commands of the curva are off: the focus goes there.
  useEffect(() => {
    if (restart) void setFocus('match-pause');
  }, [restart]);
  const finishedNotified = useRef(!initial.centre.live);
  const home = centre.home.club;
  const away = centre.away.club;
  const ownSide = initial.followedSide;

  useEffect(() => {
    if (isDone(state) && !finishedNotified.current) {
      finishedNotified.current = true;
      void actions.refresh();
      onFinished();
    }
  }, [state, actions, onFinished]);

  const clock = clockOf(state.shown);
  const score = clock.score.join('-');
  const [opened] = useState(score);
  const { goals, cards, changes } = tabellinoOf(state.shown);
  const done = isDone(state);
  const periodLabel = t(`liveMatch.period.${done ? 'FT' : restart ? BREAK[restart] : clock.period}`);
  const lines = state.shown.slice().reverse();
  const nameOf = (name: string | null) => name ?? t('liveMatch.unnamed');
  const pens = done ? centre.pens : null;
  const speedOptions = PLAY_SPEEDS.map((s) => ({
    value: s,
    label: t(`liveMatch.speedOption.${s}`),
    ...(s === 'chances' ? { topic: 'word.match.chances' as const } : {}),
  }));
  const simulateRest = useCallback(() => {
    apply({ type: 'setSpeed', speed: 'instant' });
    apply({ type: 'setPaused', paused: false });
  }, [apply]);
  /** Times he shouted at the television, or threw the remote. */
  const [jolts, setJolts] = useState(0);
  const jolt = useCallback(() => setJolts((n) => n + 1), []);
  const ownEnergy = ownSide === 'home' ? centre.home.energy : centre.away.energy;
  const live = centre.live && !done;
  const panel = useSimQuery(
    (c) => c.getCurvaPanel(),
    [`${clock.minute}.${clock.added}.${state.shown.length}`, state.lastSeq],
  ).data;
  const curva = live && panel?.available ? panel : null;
  /**
   * Where he is, and what keeps him away. Kept from when the match was going on: the engine is done with it before
   * the last minutes are shown, and from then on it has nobody at the stadium.
   */
  const place = useRef<Pick<CurvaPanelView, 'there' | 'closed' | 'banned'> | null>(null);
  if (panel && !panel.over) place.current = panel;
  /** He is not there: he watches it on television, without commands. */
  const tv = live && place.current?.there === false;
  const noSignal = tv && lost && !textOnly;
  const technology = useSimQuery((c) => c.getProtagonist(), []).data?.attributes.technology;
  const losses = useMemo(
    () => (technology === undefined ? null : lossMinutes(PRESENTATION.interface.tv, `${initial.centre.date}.${matchId}`, technology)),
    [technology, initial.centre.date, matchId],
  );
  /** Up to here the minutes have been looked at: what was due before the match was opened is over. */
  const looked = useRef(clock.minute);
  const { speed } = state;
  useEffect(() => {
    if (playback.shooting) return;
    const from = looked.current;
    looked.current = Math.max(from, clock.minute);
    // Nothing to see when the rest is simulated.
    if (tv && !textOnly && speed !== 'instant' && losses?.some((m) => m > from && m <= clock.minute)) setLost(true);
  }, [tv, textOnly, speed, losses, playback.shooting, clock.minute]);
  const hit = useCallback(() => {
    setLost(false);
    jolt();
  }, [jolt]);
  const absent = live && place.current?.closed ? 'closed' : live && place.current?.banned ? 'banned' : null;

  const side = (which: 'home' | 'away', name: string) =>
    `${name}${ownSide === which ? ` (${t('liveMatch.yours')})` : ''}`;

  const chronicle =
    lines.length === 0 ? (
      <p className={styles.dim}>{t('liveMatch.chronicleEmpty')}</p>
    ) : (
      <ol className={mstyles.chronicle} aria-live="polite" aria-relevant="additions" data-testid="chronicle">
        {lines.map((l) => (
          <Line key={l.id} line={l} />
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

  const changesList = (
    <div>
      <h3>{t('liveMatch.changesTitle')}</h3>
      {changes.length === 0 ? (
        <p className={styles.dim}>{t('liveMatch.noChanges')}</p>
      ) : (
        <ul className={`${styles.list} ${mstyles.changes}`} data-testid="changes">
          {changes.map((c, i) => (
            <li key={i}>
              {c.side === 'home' ? home.shortName : away.shortName} · {minuteText(c.minute, c.added)}&apos; ·{' '}
              {c.type === 'injury'
                ? t('liveMatch.hurtShort', { off: nameOf(c.name) })
                : t('liveMatch.change', { on: c.on ?? t(`chronicle.fresh.${c.role}`), off: nameOf(c.name) })}
              {c.type === 'sub' && c.injury ? ` ${t('liveMatch.hurtTag')}` : ''}
            </li>
          ))}
        </ul>
      )}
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
      {!done && centre.home.legs !== null && centre.away.legs !== null && (
        <StatRow topic="stat.legs" label={t('liveMatch.stat.legs')} home={`${centre.home.legs}%`} away={`${centre.away.legs}%`} />
      )}
    </div>
  );

  return (
    <div className={mstyles.board}>
      <div className={mstyles.scoreboard} style={teamBand(home.id, away.id)}>
        <div className={mstyles.scoreLine} data-testid="scoreboard">
          <ClubCrest id={home.id} size={36} />
          <TeamName club={home} />
          <span
            // A new score is a new element: it lights up once, not when the match is opened again.
            key={score}
            className={`${mstyles.score} ${!still && !done && score !== opened ? mstyles.scored : ''}`}
          >
            {clock.score[0]} - {clock.score[1]}
          </span>
          <TeamName club={away} />
          <ClubCrest id={away.id} size={36} />
          <span className={`${mstyles.clock} ${styles.dim}`}>
            {!done && clock.minute > 0 && (
              <strong className={mstyles.minute}>
                {t('liveMatch.minute', { minute: minuteText(clock.minute, clock.added) })}
              </strong>
            )}
            <span>
              {periodLabel}
              {pens ? ` · ${t('liveMatch.pens', { home: pens[0], away: pens[1] })}` : ''}
              {!done && !restart && centre.weather && <span className={mstyles.long}> · {weatherText(t, centre.weather)}</span>}
              {done && centre.result?.aet && !pens ? ` · ${t('liveMatch.aet')}` : ''}
            </span>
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
              onPress={() => apply(restart ? { type: 'goOn' } : { type: 'setPaused', paused: !state.paused })}
              aria-pressed={restart ? undefined : state.paused}
            >
              {t(restart ? `liveMatch.restart.${restart}` : state.paused ? 'liveMatch.resume' : 'liveMatch.pause')}
            </FocusButton>
            <OptionGroup<Speed>
              label={t('liveMatch.speed')}
              options={speedOptions}
              value={state.speed}
              onChange={(speed) => {
                apply({ type: 'setSpeed', speed });
                // Remembered: the next match starts from here, and the settings say so.
                if (speed !== 'instant') prefs.setPrefs({ matchSpeed: speed });
              }}
            />
            <FocusButton onPress={simulateRest}>{t('liveMatch.simulateRest')}</FocusButton>
          </div>
        )}
      </div>
      {!done && centre.flow !== null && <Flow flow={centre.flow} home={home.name} away={away.name} />}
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
                {changesList}
              </>
            ) : textOnly ? (
              <>
                <h2>{t('liveMatch.chronicleTitle')}</h2>
                {chronicle}
              </>
            ) : (
              <PitchView playback={playback} home={home} away={away} followedSide={ownSide} tv={tv} lost={noSignal} jolts={jolts} />
            )}
          </div>
          <div className={`${styles.panel} ${mstyles.box} ${mstyles.lower}`}>
            {done ? (
              <h2>{t('liveMatch.chronicleTitle')}</h2>
            ) : (
              <div className={mstyles.tabRow}>
                <OptionGroup<Tab>
                  label={t('liveMatch.tabs')}
                  options={TABS.filter((x) => !textOnly || x !== 'chronicle').map((x) => ({
                    value: x,
                    label: t(`liveMatch.tab.${x}`),
                  }))}
                  value={tab}
                  onChange={setTab}
                />
                <FocusButton
                  role="switch"
                  aria-checked={prefs.sound === 'on'}
                  aria-keyshortcuts="M"
                  onPress={toggleSound}
                >
                  {t(`liveMatch.sound.${prefs.sound}`)}
                </FocusButton>
              </div>
            )}
            <div className={mstyles.scroll}>
              {done || tab === 'chronicle' ? chronicle : tab === 'tabellino' ? (
                <>
                  {tabellino}
                  {changesList}
                </>
              ) : (
                stats
              )}
            </div>
          </div>
        </div>

        <div className={mstyles.column}>
          <div className={`${styles.panel} ${mstyles.box} ${mstyles.support}`} data-testid="support">
            <h2>
              <FactWord topic="stat.barometer" label={t('liveMatch.barometerTitle')} />
            </h2>
            <Meter label={side('home', home.name)} value={centre.home.barometer} />
            <Meter label={side('away', away.name)} value={centre.away.barometer} />
            {live && !absent && ownEnergy !== null && <Meter topic="stat.energy" label={t('liveMatch.energyLabel')} value={ownEnergy} word={curva ? t(`matchday.panel.breath.${curva.breath}`) : undefined} />}
            {curva && <Meter topic="word.match.tension" label={t('liveMatch.tensionLabel')} value={curva.tension} word={t(`matchday.panel.heat.${curva.heat}`)} />}
            {curva && !tv ? (
              <LastAction last={curva.last} rivals={curva.rivalChantActive} />
            ) : (
              <p className={styles.dim} role="status">
                {t('liveMatch.support', {
                  home: Math.round(centre.home.support),
                  away: Math.round(centre.away.support),
                })}
              </p>
            )}
            {centre.guestsOut && !absent && (
              <p className={styles.dim} data-testid="no-guests">
                {t('liveMatch.noGuests')}
              </p>
            )}
          </div>
          {done ? (
            <ReportsList currentId={matchId} />
          ) : tv ? (
            <TvPanel why={absent} lost={noSignal} onJolt={jolt} onHit={hit} />
          ) : (
            curva && <CurvaPanel view={curva} onActed={fetchActionLines} onMenu={setHeld} waiting={playback.shooting} />
          )}
          {absent && !tv && (
            <div className={`${styles.panel} ${mstyles.box}`} data-testid="curva-closed">
              <h2><FactWord topic="word.match.panel" label={t('matchday.panel.title')} /></h2>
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
  const onTv = useGameStore((s) => s.snapshot?.flags.matchOnTv ?? false);
  const snapshot = useGameStore((s) => s.snapshot);
  const matchId = useUiStore((s) => s.matchId);
  const [version, setVersion] = useState(0);
  const plan = useTodayPlan();
  const held = useHeld(plan?.matchId);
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
        <h1 id="match-title"><ScreenWord screen="match" label={t('liveMatch.title')} /></h1>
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
              {held ? (
                <ToFinale />
              ) : (
                <>
                  <FocusButton variant="primary" disabled={busy} onPress={() => run(startPlay, plan.matchId)}>
                    {t(onTv ? 'liveMatch.watch' : 'liveMatch.play')}
                  </FocusButton>
                  <FocusButton disabled={busy} onPress={() => run(startSimulate, plan.matchId)}>
                    {t('liveMatch.simulate')}
                  </FocusButton>
                </>
              )}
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
