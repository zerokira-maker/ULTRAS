/**
 * Runs a worker query when mounted and whenever `deps` change (typically the game
 * date from the snapshot). Errors are exposed as i18n keys.
 */
import { useEffect, useState } from 'react';
import type { SimWorkerApi } from '@/worker/simService';
import { getSimClient } from './simClient';

export interface QueryState<T> {
  data: T | null;
  errorKey: string | null;
  loading: boolean;
}

export function useSimQuery<T>(
  fn: (client: SimWorkerApi) => Promise<T>,
  deps: readonly unknown[],
): QueryState<T> {
  const [state, setState] = useState<QueryState<T>>({ data: null, errorKey: null, loading: true });
  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, errorKey: null, loading: true }));
    fn(getSimClient())
      .then((data) => active && setState({ data, errorKey: null, loading: false }))
      .catch((err: unknown) => {
        if (!active) return;
        const message = err instanceof Error ? err.message : '';
        setState({
          data: null,
          errorKey: /^error\.[\w.]+$/.test(message) ? message : 'error.generic',
          loading: false,
        });
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
