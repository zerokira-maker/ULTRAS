/** "Animations" of the settings, for the whole interface: as the system says, or always one way. */
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { PRESENTATION } from '@/data/presentation';
import { isMotionReduced, usePrefs } from './prefs';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** Followed also when the system or the setting changes. */
export function useMotionReduced(): boolean {
  const system = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
  return isMotionReduced(usePrefs((s) => s.motion), system);
}

/** Tells the style sheets (global.css: with data-motion="reduced" nothing moves) and gives them their times. */
export function useMotionStyles(): void {
  const reduced = useMotionReduced();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const { enter, change } = PRESENTATION.interface;
    root.dataset.motion = reduced ? 'reduced' : 'full';
    root.style.setProperty('--enter-ms', `${enter.ms}ms`);
    root.style.setProperty('--enter-shift', `${enter.shift}rem`);
    root.style.setProperty('--glow-ms', `${change.glowMs}ms`);
  }, [reduced]);
}
