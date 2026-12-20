import type { GameActions } from '../../store/gameStore';

/** Outcome of a match action: null when it worked, else the i18n error key. */
export type ActionError = string | null;

/** "Gioca": starts the live match (idempotent for the match already live). */
export async function startPlay(actions: GameActions, matchId: string): Promise<ActionError> {
  const res = await actions.dispatch({ type: 'startLiveMatch', matchId });
  return res.ok ? null : res.errorKey;
}

/** "Simula": plays the whole match at once; the report stays available on the match screen. */
export async function startSimulate(actions: GameActions, matchId: string): Promise<ActionError> {
  const err = await startPlay(actions, matchId);
  if (err) return err;
  const res = await actions.dispatch({ type: 'finishLiveMatch' });
  return res.ok ? null : res.errorKey;
}
