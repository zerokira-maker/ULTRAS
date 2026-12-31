/**
 * App root: start screen before a game exists, FM-style shell after.
 * Text only through t(); all controls go through the Focus* components.
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameActions, useGameStore } from './store/gameStore';
import { useMotionStyles } from './motion';
import { rootFontSize, usePrefs } from './prefs';
import { uiStore } from './uiStore';
import { accentFor, applyAccent, applyClubColors } from './accent';
import { setBackFallback } from './input/back';
import { useInput } from './input/useInput';
import { FocusButton } from './components/FocusButton';
import { StartScreen } from './screens/StartScreen';
import { Shell } from './shell/Shell';
import { ErrorBanner } from './shell/ErrorBanner';
import styles from './screens/screens.module.css';

function DataErrorScreen() {
  const { t } = useTranslation();
  const actions = useGameActions();
  return (
    <div className={styles.center} role="alert">
      <h1>{t('app.title')}</h1>
      <p>{t('error.data')}</p>
      <FocusButton focusKey="retry" variant="primary" onPress={() => actions.retryLast()}>
        {t('error.retry')}
      </FocusButton>
    </div>
  );
}

export function App() {
  const { t } = useTranslation();
  const hasGame = useGameStore((s) => s.snapshot !== null);
  const errorKey = useGameStore((s) => s.errorKey);
  const language = usePrefs((s) => s.language);
  const textScale = usePrefs((s) => s.textScale);
  const accentColor = useGameStore((s) => s.snapshot?.followedClub.colors[0] ?? null);
  const secondColor = useGameStore((s) => s.snapshot?.followedClub.colors[1] ?? null);

  useInput();
  useMotionStyles();

  useEffect(() => {
    const resize = () => {
      document.documentElement.style.fontSize = `${rootFontSize(window.innerWidth, window.innerHeight, textScale)}px`;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [textScale]);

  useEffect(() => {
    applyAccent(accentFor(accentColor));
    applyClubColors(accentColor && secondColor ? [accentColor, secondColor] : null);
  }, [accentColor, secondColor]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Back: leave the current screen for Home (in game) or the start menu.
  useEffect(() => {
    setBackFallback(() => {
      const ui = uiStore.getState();
      if (hasGame) {
        if (ui.screen === 'club' && ui.clubId !== null) ui.setScreen(ui.returnScreen);
        else if (ui.screen === 'members' && ui.returnMessageId !== null) ui.openMessage(ui.returnMessageId);
        else if (ui.screen !== 'home') ui.setScreen('home');
      } else if (ui.startView !== 'menu') {
        ui.setStartView('menu');
      }
    });
    return () => setBackFallback(null);
  }, [hasGame]);

  let content;
  if (errorKey === 'error.data') content = <DataErrorScreen />;
  else if (hasGame) content = <Shell />;
  else
    content = (
      <>
        <ErrorBanner />
        <StartScreen />
      </>
    );

  return (
    <>
      {content}
      <div className="rotate" role="alert">
        <h1>{t('rotate.title')}</h1>
        <p>{t('rotate.hint')}</p>
      </div>
    </>
  );
}
