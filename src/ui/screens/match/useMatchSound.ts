/** The sound of the match on the screen: when it can be heard, how loud, and the M key. */
import { useEffect } from 'react';
import { speaker } from '@/render/audio/speaker';
import { isTextFieldLike, type FieldLike } from '../../input/textField';
import { prefsStore, usePrefs } from '../../prefs';
import { isDone } from './logic';
import type { MatchPlayback } from './useMatchPlayback';

export const toggleSound = (): void => {
  const { sound, setPrefs } = prefsStore.getState();
  setPrefs({ sound: sound === 'on' ? 'off' : 'on' });
};

/** The speaker follows the preferences for as long as a screen uses it. */
export function useSpeakerPrefs(): void {
  const on = usePrefs((s) => s.sound) === 'on';
  const general = usePrefs((s) => s.volumeGeneral);
  const effects = usePrefs((s) => s.volumeEffects);
  const ambience = usePrefs((s) => s.volumeAmbience);
  useEffect(() => speaker.set(on, { general, effects, ambience }), [on, general, effects, ambience]);
}

export function useMatchSound({ running, restart, state }: Pick<MatchPlayback, 'running' | 'restart' | 'state'>): void {
  useSpeakerPrefs();
  const done = isDone(state);
  const instant = state.speed === 'instant';
  const resting = restart !== null && state.resting;
  useEffect(() => {
    // At a break as at the end: the last whistles are heard, then the stadium goes quiet.
    if (done || resting) speaker.finish();
    // The rest is simulated all together: there is nothing to listen to.
    else if (instant) speaker.leave();
    else if (running) speaker.wake();
    else speaker.pause();
  }, [done, resting, instant, running]);
  useEffect(() => () => speaker.leave(), []);

  useEffect(() => {
    if (done) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || isTextFieldLike(e.target as FieldLike | null)) return;
      if (e.key === 'm' || e.key === 'M') toggleSound();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [done]);
}
