/**
 * Runs a worker query when mounted and whenever `deps` change (typically the game
 * date from the snapshot). Errors are exposed as i18n keys.
 */
import { useCallback, useEffect, useState } from 'react';
import type { SimWorkerApi } from '@/worker/simService';
import { useGameStore } from '../store/gameStore';
import { getSimClient } from './simClient';

export interface QueryState<T> {
  data: T | null;
  errorKey: string | null;
  loading: boolean;
}

export interface Query<T> extends QueryState<T> {
  /** Asks again, after an error. */
  retry: () => void;
}

export function useSimQuery<T>(fn: (client: SimWorkerApi) => Promise<T>, deps: readonly unknown[]): Query<T> {
  const game = useGameStore((s) => s.game);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<QueryState<T> & { game: number }>({ data: null, errorKey: null, loading: true, game });
  useEffect(() => {
    let active = true;
    setState((s) => ({ data: s.game === game ? s.data : null, errorKey: null, loading: true, game }));
    fn(getSimClient())
      .then((data) => active && setState({ data, errorKey: null, loading: false, game }))
      .catch((err: unknown) => {
        if (!active) return;
        const message = err instanceof Error ? err.message : '';
        setState({
          data: null,
          errorKey: /^error\.[\w.]+$/.test(message) ? message : 'error.generic',
          loading: false,
          game,
        });
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, game, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // Never the data of another game, not even for the first frame.
  const { data, errorKey, loading } = state.game === game ? state : { data: null, errorKey: null, loading: true };
  return { data, errorKey, loading, retry };
}
