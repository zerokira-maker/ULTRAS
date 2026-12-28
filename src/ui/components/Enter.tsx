import type { ReactNode } from 'react';
import { PRESENTATION } from '@/data/presentation';
import styles from './ui.module.css';

/**
 * A screen or a tab that has just opened: it fades in, already in place and ready for clicks and keys
 * (the old one is gone at once). Give it a `key` that changes with what it shows.
 */
export function Enter({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  const still = id !== undefined && PRESENTATION.interface.enter.still.includes(id);
  return <div className={`${className ?? styles.stack} ${still ? '' : styles.enter}`}>{children}</div>;
}
