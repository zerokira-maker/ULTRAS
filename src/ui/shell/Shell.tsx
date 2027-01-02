import { SearchBar } from '../search/SearchBar';
import { BannersScreen } from '../screens/BannersScreen';
import { WorkScreen } from '../screens/WorkScreen';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { Snapshot } from '@/core/snapshot';
import { useGameStore } from '../store/gameStore';
import { SCREENS, uiStore, useUiStore, type Screen } from '../uiStore';
import { Hint } from '../components/Explain';
import { FocusButton, type HintText } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { CashOwner, GroupCash, OwnMoney } from '../components/Money';
import { Enter } from '../components/Enter';
import { formatDate } from '../format';
import { FactBox } from '../guide/RoleSheet';
import { closeBoxes } from '../input/explain';
import { FIRST_DECISION_KEY, useLanguage } from '../screens/shared';
import { VenturesScreen } from '../screens/VenturesScreen';
import { CareerScreen } from '../screens/CareerScreen';
import { CurvaScreen } from '../screens/CurvaScreen';
import { FanbasesScreen } from '../screens/FanbasesScreen';
import { GroupScreen } from '../screens/GroupScreen';
import { MembersScreen } from '../screens/MembersScreen';
import { OrgChartScreen } from '../screens/OrgChartScreen';
import { NewsScreen } from '../screens/NewsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ClubScreen } from '../screens/ClubScreen';
import { CupScreen } from '../screens/CupScreen';
import { FixturesScreen } from '../screens/FixturesScreen';
import { HonoursScreen } from '../screens/HonoursScreen';
import { InboxScreen } from '../screens/InboxScreen';
import { MatchScreen } from '../screens/MatchScreen';
import { MatchdayPlanScreen } from '../screens/MatchdayPlanScreen';
import { ResultsScreen } from '../screens/ResultsScreen';
import { SavesScreen } from '../screens/SavesScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SocietyScreen } from '../screens/SocietyScreen';
import { StandingsScreen } from '../screens/StandingsScreen';
import { TripsScreen } from '../screens/TripsScreen';
import { EconomyScreen } from '../screens/EconomyScreen';
import { InventoryScreen } from '../screens/InventoryScreen';
import { JusticeScreen } from '../screens/JusticeScreen';
import { AutosaveWarning, ErrorBanner } from './ErrorBanner';
import { ContinueBox } from './ContinueBox';
import { DeadlineBar } from './DeadlineBar';
import { MatchDayBar } from './MatchDayBar';
import { Notice } from './Notice';
import { UpdateBar } from './UpdateBar';
import { useUpdateStatus } from '../update';
import { useNotice, useShellData } from './useShell';
import styles from './shell.module.css';
import uiStyles from '../components/ui.module.css';
import { ClubCrest } from '../art/ClubCrest';
import { Icon } from '../art/icons';
import { SCREEN_ICON } from '../art/iconMap';

const SCREEN_VIEWS: Record<Screen, () => React.JSX.Element | null> = {
  home: HomeScreen,
  inbox: InboxScreen,
  profile: ProfileScreen,
  career: CareerScreen,
  ventures: VenturesScreen,
  work: WorkScreen,
  group: GroupScreen,
  members: MembersScreen,
  orgchart: OrgChartScreen,
  curva: CurvaScreen,
  fanbases: FanbasesScreen,
  society: SocietyScreen,
  news: NewsScreen,
  standings: StandingsScreen,
  results: ResultsScreen,
  fixtures: FixturesScreen,
  match: MatchScreen,
  matchplan: MatchdayPlanScreen,
  trips: TripsScreen,
  economy: EconomyScreen,
  inventory: InventoryScreen,
  banners: BannersScreen,
  justice: JusticeScreen,
  cup: CupScreen,
  honours: HonoursScreen,
  club: ClubScreen,
  settings: SettingsScreen,
  saves: SavesScreen,
};

/** How many things wait on a screen. Drawn by the style sheet: the name of the button stays the name of the screen. */
interface Counter {
  count: number;
  text: string;
}

/** «Imprese»: evenings still to fill, or the one thing it waits for. */
function ventureCounter(v: Snapshot['venture'], t: TFunction): Counter {
  if (!v) return { count: 0, text: '' };
  if (v.stage === 'running') return { count: v.eveningsLeft, text: t('ventureUi.shell.count.evenings', { count: v.eveningsLeft }) };
  return { count: 1, text: t(`ventureUi.shell.count.${v.stage === 'offer' ? 'offer' : 'finale'}`) };
}

/** One of the two sums at the top, with its box. The same words are in the Group and Profile screens for the focus. */
function Sum({ hint, children }: { hint: HintText; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span ref={ref}>
      {children}
      <Hint anchor={ref} side="beside" box={() => <FactBox topic={hint.topic} name={hint.name} />} />
    </span>
  );
}

export function Shell() {
  const snapshot = useGameStore((s) => s.snapshot);
  return snapshot && <Frame snapshot={snapshot} />;
}

function Frame({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const screen = useUiStore((s) => s.screen);
  const { today, state, due, appointment, cash, toDecide, trials } = useShellData(snapshot);
  const { notice, hide } = useNotice(snapshot, screen);
  const onMatch = screen === 'match';
  const shown = onMatch ? null : notice;
  const updateReady = useUpdateStatus() === 'ready';
  const [updateHidden, setUpdateHidden] = useState(false);
  // The Saves screen has its own line for it.
  const updateShown = updateReady && !updateHidden && !onMatch && screen !== 'saves';

  const counters: Partial<Record<Screen, Counter>> = {
    home: { count: toDecide, text: t('shell.toDecide', { count: toDecide }) },
    inbox: { count: snapshot.unreadCount, text: t('app.unread', { count: snapshot.unreadCount }) },
    match: { count: today ? 1 : 0, text: t('shell.matchToday') },
    justice: { count: trials, text: t('shell.trials', { count: trials }) },
    ventures: ventureCounter(snapshot.venture, t),
  };

  // The screen is drawn again when its own data change, not at every change of the frame.
  const view = useMemo(() => {
    const ScreenView = SCREEN_VIEWS[screen];
    // The match fills the space left: no box around it, and its pitch starts at once.
    if (screen === 'match') return <ScreenView />;
    return (
      <Enter key={screen} id={screen} className="">
        <ScreenView />
      </Enter>
    );
  }, [screen]);

  useEffect(closeBoxes, [screen, snapshot.date]);

  // Keep focus inside the app when the focused control disappears with its screen, its bar or the notice.
  const bars = `${today !== null} ${due.length > 0} ${shown !== null} ${updateShown}`;
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (document.activeElement === document.body || document.activeElement === null) void setFocus('content');
    }, 50);
    return () => window.clearTimeout(id);
  }, [screen, bars]);

  return (
    <CashOwner.Provider value={cash}>
      <div className={styles.shell}>
        <FocusRegion focusKey="topbar" className={styles.topbar} preferredChildFocusKey="continue">
          <span className={styles.brand}>
            <ClubCrest id={snapshot.followedClub.id} size={32} />
            {t('app.title')}
          </span>
          <span className={styles.date} data-testid="game-date">
            {formatDate(snapshot.date, language)}
          </span>
          <div className={styles.sums}>
            <Sum hint={{ topic: 'stat.treasury', name: t('groupUi.treasury') }}>
              <GroupCash testId="treasury" text={(amount) => t('app.treasury', { amount })} />
            </Sum>
            <Sum hint={{ topic: 'word.top.money', name: t('profile.money') }}>
              <OwnMoney testId="personal-money" text={(amount) => t('app.personalMoney', { amount })} />
            </Sum>
          </div>
          <SearchBar date={snapshot.date} />
          <ContinueBox snapshot={snapshot} state={state} today={today} next={appointment} />
        </FocusRegion>
        <FocusRegion focusKey="sidebar" className={styles.sidebar} role="navigation" aria-label={t('nav.label')}>
          {SCREENS.map((s) => {
            const counter = counters[s];
            const on = counter !== undefined && counter.count > 0;
            return (
              <FocusButton
                key={s}
                focusKey={`nav-${s}`}
                variant="nav"
                selected={s === screen}
                aria-current={s === screen ? 'page' : undefined}
                aria-describedby={on ? `nav-count-${s}` : undefined}
                hint={{ topic: `screen.${s}`, name: t(`nav.${s}`), side: 'beside' }}
                onPress={() => uiStore.getState().setScreen(s)}
              >
                <Icon name={SCREEN_ICON[s]} />
                {t(`nav.${s}`)}
                {on && <span className={styles.badge} data-testid={`count-${s}`} data-count={counter.count} aria-hidden="true" />}
              </FocusButton>
            );
          })}
          {SCREENS.map((s) => {
            const counter = counters[s];
            return counter && counter.count > 0 ? (
              <span key={s} id={`nav-count-${s}`} hidden>
                {counter.text}
              </span>
            ) : null;
          })}
        </FocusRegion>
        <main className={`${styles.main} ${onMatch ? styles.mainFill : ''}`} data-notice={shown ? '' : undefined}>
          <ErrorBanner />
          <AutosaveWarning />
          {updateShown && <UpdateBar onHide={() => setUpdateHidden(true)} />}
          {today && !onMatch && <MatchDayBar plan={today} live={snapshot.liveMatchId === today.matchId} />}
          {!onMatch && screen !== 'inbox' && <DeadlineBar due={due} />}
          <FocusRegion
            focusKey="content"
            className={styles.content}
            autoFocus={screen === 'home'}
            preferredChildFocusKey={FIRST_DECISION_KEY}
          >
            {view}
          </FocusRegion>
        </main>
        {/* Always there: a region that comes with its text is not read. */}
        <div className={uiStyles.srOnly} aria-live="polite">
          {shown && `${t('shell.newMessage')}: ${t(shown.message.titleKey, shown.message.params)}`}
        </div>
        {shown && <Notice notice={shown} onHide={hide} />}
      </div>
    </CashOwner.Provider>
  );
}
