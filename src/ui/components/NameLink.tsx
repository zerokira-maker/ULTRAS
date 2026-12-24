/** Clickable names (people and clubs): always yellow and underlined, wherever they are. */
import type { ReactNode } from 'react';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import styles from './ui.module.css';

/** The name inside a button that opens a profile or a club page. */
export function NameText({ children }: { children: ReactNode }) {
  return <span className={styles.name}>{children}</span>;
}

/**
 * A name inside a sentence. An inline link, so the lines of the paragraph do not
 * move; its touch area is taller than the text (see .nameInline).
 */
export function NameLink({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  const { ref, focused, focusSelf } = useFocusable<object, HTMLAnchorElement>({
    onEnterPress: () => ref.current?.click(),
  });
  return (
    <a
      ref={ref}
      href="#"
      className={[styles.name, styles.nameInline, focused ? styles.focused : ''].filter(Boolean).join(' ')}
      onClick={(e) => {
        e.preventDefault();
        focusSelf();
        onPress();
      }}
    >
      {children}
    </a>
  );
}
