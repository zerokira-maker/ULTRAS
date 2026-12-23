import { useTranslation } from 'react-i18next';
import { useGameActions, useGameStore } from '../store/gameStore';
import { FocusButton } from '../components/FocusButton';
import { uiStore } from '../uiStore';
import { startPlay, startSimulate } from './match/actions';

/**
 * What can be done with today's match: play or simulate it, or go back to it
 * when it is already being played. Errors show in the shell's error banner.
 */
export function MatchDayActions({ matchId }: { matchId: string }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const live = useGameStore((s) => s.snapshot?.liveMatchId === matchId);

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
  return (
    <>
      <FocusButton variant="primary" disabled={busy} onPress={() => run(startPlay)}>
        {t('liveMatch.play')}
      </FocusButton>
      <FocusButton disabled={busy} onPress={() => run(startSimulate)}>
        {t('liveMatch.simulate')}
      </FocusButton>
    </>
  );
}
