import { useEffect, useRef, type FocusEvent } from 'react';
import { doesFocusableExist, getCurrentFocusKey, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { nextFocus } from './logic';

/**
 * A section whose focused control may go away with new `data`: the focus moves to the same key if it
 * is still there, else to the first of `keys`. Spread the result on the section.
 */
export function useKeptFocus(data: unknown, keys: readonly string[]) {
  const ref = useRef<HTMLElement>(null);
  /** The focus is inside the section, or was when its control was switched off. */
  const held = useRef(false);
  const others = useRef(keys);
  others.current = keys;

  useEffect(() => {
    if (!held.current || ref.current?.contains(document.activeElement)) return;
    held.current = false;
    // Something else has it by now: the user has moved on.
    if (document.activeElement !== document.body) return;
    const last = getCurrentFocusKey();
    // After the library has dropped the control, or it would move the focus once more by itself.
    window.setTimeout(() => {
      const next = nextFocus([last, ...others.current], doesFocusableExist);
      if (next) void setFocus(next);
    }, 0);
  }, [data]);

  return {
    ref,
    onFocus: () => (held.current = true),
    // The browser takes the focus off a control disabled while its command runs: the user has not left.
    onBlur: (e: FocusEvent<HTMLElement>) =>
      (held.current = e.relatedTarget === null && e.target instanceof HTMLButtonElement && e.target.disabled),
  };
}
