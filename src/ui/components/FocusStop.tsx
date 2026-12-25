/**
 * List item that only takes the focus. A controller scrolls by moving the focus, so a list with
 * nothing to press needs a stop on every item, or what is below the screen is out of reach.
 * Not in the Tab order: there is nothing to do on it.
 */
import type { LiHTMLAttributes } from 'react';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import styles from './ui.module.css';

export function FocusStop({
  focusKey,
  className,
  ...rest
}: LiHTMLAttributes<HTMLLIElement> & { focusKey?: string }) {
  const { ref, focused } = useFocusable<object, HTMLLIElement>(focusKey ? { focusKey } : {});
  return (
    <li
      {...rest}
      ref={ref}
      tabIndex={-1}
      className={[focused ? styles.focused : '', className ?? ''].filter(Boolean).join(' ')}
    />
  );
}
