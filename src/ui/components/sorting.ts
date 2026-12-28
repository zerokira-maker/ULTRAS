/** Order of the rows of a table: pure, tested in tests/interface.test.ts. */
export interface SortState<K extends string> {
  key: K;
  dir: 'asc' | 'desc';
}

export interface SortColumn<T> {
  /** Null = nothing to compare: always at the end. */
  value: (row: T) => number | string | null;
  /** Direction of the first press. */
  dir: 'asc' | 'desc';
}
export type SortColumns<T, K extends string> = Record<K, SortColumn<T>>;

/** Press on a header: same key flips direction, new key starts at its natural direction. */
export function nextSort<K extends string>(current: SortState<K> | null, key: K, naturalDir: 'asc' | 'desc'): SortState<K> {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: naturalDir };
}

/** Sorted copy; ties, and null, keep the order given. */
export function sortRows<T, K extends string>(rows: readonly T[], columns: SortColumns<T, K>, sort: SortState<K> | null): T[] {
  if (!sort) return rows.slice();
  const { value } = columns[sort.key];
  const sign = sort.dir === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === null || vb === null) return Number(va === null) - Number(vb === null);
    return sign * (typeof va === 'string' ? va.localeCompare(String(vb)) : va - Number(vb));
  });
}
