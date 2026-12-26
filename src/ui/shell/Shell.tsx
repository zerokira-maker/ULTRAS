import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { useGameActions, useGameStore } from '../store/gameStore';
import { SCREENS, uiStore, useUiStore, type Screen } from '../uiStore';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { formatCurrency, formatDate } from '../format';
import { useLanguage } from '../screens/shared';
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
import { MatchDayBar } from './MatchDayBar';
import styles from './shell.module.css';

const SCREEN_VIEWS: Record<Screen, () => React.JSX.Element | null> = {
  home: HomeScreen,
  inbox: InboxScreen,
  profile: ProfileScreen,
  career: CareerScreen,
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
  justice: JusticeScreen,
  cup: CupScreen,
  honours: HonoursScreen,
  club: ClubScreen,
  settings: SettingsScreen,
  saves: SavesScreen,
};

export function Shell() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const actions = useGameActions();
  const screen = useUiStore((s) => s.screen);
  const ScreenView = SCREEN_VIEWS[screen];

  // Keep focus inside the app when the focused control disappears with a screen change.
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (document.activeElement === document.body || document.activeElement === null) void setFocus('content');
    }, 50);
    return () => window.clearTimeout(id);
  }, [screen]);

  if (!snapshot) return null;

  return (
    <div className={styles.shell}>
      <FocusRegion focusKey="topbar" className={styles.topbar}>
        <span className={styles.brand}>{t('app.title')}</span>
        <span className={styles.date} data-testid="game-date">
          {formatDate(snapshot.date, language)}
        </span>
        <span data-testid="treasury">{t('app.treasury', { amount: formatCurrency(snapshot.treasury, language) })}</span>
        <span data-testid="personal-money">
          {t('app.personalMoney', { amount: formatCurrency(snapshot.protagonist.personalMoney, language) })}
        </span>
        <span className={styles.spacer} />
        <FocusButton
          focusKey="continue"
          variant="primary"
          disabled={busy}
          onPress={() => void actions.continueGame()}
        >
          {t(snapshot.blockedBy ? 'app.decide' : 'app.continue')}
        </FocusButton>
      </FocusRegion>
      <FocusRegion focusKey="sidebar" className={styles.sidebar} role="navigation" aria-label={t('nav.label')}>
        {SCREENS.map((s) => (
          <FocusButton
            key={s}
            focusKey={`nav-${s}`}
            variant="nav"
            selected={s === screen}
            aria-current={s === screen ? 'page' : undefined}
            onPress={() => uiStore.getState().setScreen(s)}
          >
            {t(`nav.${s}`)}
            {s === 'inbox' && snapshot.unreadCount > 0 && <span className={styles.badge}>{snapshot.unreadCount}</span>}
          </FocusButton>
        ))}
      </FocusRegion>
      <main className={`${styles.main} ${screen === 'match' ? styles.mainFill : ''}`}>
        <ErrorBanner />
        <AutosaveWarning />
        <MatchDayBar />
        <FocusRegion focusKey="content" className={styles.content} autoFocus={screen === 'home'}>
          <ScreenView />
        </FocusRegion>
      </main>
    </div>
  );
}
