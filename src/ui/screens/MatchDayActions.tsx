import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { speaker } from '@/render/audio/speaker';
import { prefsStore } from '../prefs';
import { useGameActions, useGameStore } from '../store/gameStore';
import { FocusButton } from '../components/FocusButton';
import { uiStore } from '../uiStore';
import { startPlay, startSimulate } from './match/actions';

/** Today's match waits for the finale of his story: the way there, in place of Play and Simulate. */
export const useHeld = (matchId: string | undefined): boolean => useGameStore((s) => !!matchId && s.snapshot?.venture?.holdsMatch === matchId);

export function ToFinale({ focusKey }: { focusKey?: string }) {
  const { t } = useTranslation();
  return (
    <FocusButton variant="primary" focusKey={focusKey} onPress={() => uiStore.getState().setScreen('ventures')}>
      {t('ventureUi.shell.button')}
    </FocusButton>
  );
}

/**
 * What can be done with today's match: play or simulate it, or go back to it
 * when it is already being played. Errors show in the shell's error banner.
 */
export function MatchDayActions({ matchId }: { matchId: string }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const onTv = useGameStore((s) => s.snapshot?.flags.matchOnTv ?? false);
  const held = useHeld(matchId);
  const live = useGameStore((s) => s.snapshot?.liveMatchId === matchId);
  // There is a match to follow: its sounds are made now, while nothing moves, and not at the first whistle.
  useEffect(() => {
    if (prefsStore.getState().sound === 'on') speaker.prepare();
  }, []);

  const run = (action: typeof startPlay) =>
    void action(actions, matchId).then((err) => {
      if (!err) uiStore.getState().openMatch(matchId);
    });

  if (live) {
    return (
      <FocusButton variant="primary" disabled={busy} onPress={() => uiStore.getState().openMatch(matchId)}>
        {t('matchdayBar.back')}
      </FocusButton>
    );
  }
  if (held) return <ToFinale />;
  return (
    <>
      <FocusButton variant="primary" disabled={busy} onPress={() => run(startPlay)}>
        {t(onTv ? 'liveMatch.watch' : 'liveMatch.play')}
      </FocusButton>
      <FocusButton disabled={busy} onPress={() => run(startSimulate)}>
        {t('liveMatch.simulate')}
      </FocusButton>
    </>
  );
}
