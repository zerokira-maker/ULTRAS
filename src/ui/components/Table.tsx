/** Pieces of the data tables (sez. 26.2): box, sortable headers. Rows and cells keep the style of their screen. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FocusButton } from './FocusButton';
import type { Topic } from '../guide/rules';
import { nextSort, sortRows, type SortColumns, type SortState } from './sorting';
import styles from './ui.module.css';

/**
 * Box of a table. A table that fits scrolls with the page and its header stays at the top of it. One that is
 * wider than the box gets its own scrolling, both ways, and the header stays at the top of the box:
 * a header cannot follow the page from inside something that scrolls sideways.
 */
export function TableBox({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const table = box?.querySelector('table');
    if (!box || !table) return;
    // Straight on the element, before it is painted: the first answer comes with the first frame.
    const observer = new ResizeObserver(() => {
      const wide = table.offsetWidth > box.offsetWidth;
      if (wide === box.hasAttribute('data-wide')) return;
      box.toggleAttribute('data-wide', wide);
      // What scrolls is another box now: the row with the focus has to be in sight in this one too.
      const focused = document.activeElement;
      if (box.contains(focused)) focused?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    observer.observe(box);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={`${styles.tableBox} ${className ?? ''}`}>
      {children}
    </div>
  );
}

export interface SortHeaderProps {
  label: string;
  /** Said to who cannot see the column: "Ordina per ...". Default: the label. */
  name?: string;
  /** Null when the table is sorted by something else. */
  dir: 'asc' | 'desc' | null;
  onSort: () => void;
  className?: string;
  /** What the column is, when its name does not say it (guide.<topic>). */
  topic?: Topic;
}

export function SortHeader({ label, name, dir, onSort, className, topic }: SortHeaderProps) {
  const { t } = useTranslation();
  return (
    <th scope="col" className={className} aria-sort={dir === null ? 'none' : dir === 'asc' ? 'ascending' : 'descending'}>
      <FocusButton
        className={styles.sortButton}
        aria-label={t('standings.sortBy', { column: name ?? label })}
        hint={topic && { topic, name: name ?? label }}
        onPress={onSort}
      >
        {label}
        <span className={styles.sortMark} aria-hidden="true">
          {dir === 'asc' ? '▲' : dir === 'desc' ? '▼' : ''}
        </span>
      </FocusButton>
    </th>
  );
}

/** Rows in the order chosen, and what a header needs. `columns` is a constant of the module. */
export function useSort<T, K extends string>(rows: readonly T[], columns: SortColumns<T, K>, first: SortState<NoInfer<K>> | null = null) {
  const [sort, setSort] = useState<SortState<K> | null>(first);
  const sorted = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);
  const head = (key: K) => ({
    dir: sort?.key === key ? sort.dir : null,
    onSort: () => setSort((s) => nextSort(s, key, columns[key].dir)),
  });
  return { sorted, head };
}
