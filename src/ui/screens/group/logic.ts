/** Pure UI logic of the M3 screens (members table, filters, hidden values). Tested in tests/groupUi.test.ts. */
import type { MemberRowView2 } from '@/sim/group/views';
import type { HiddenAttributeView } from '@/sim/members/knowledge';
import { nextSort, normalizeText, type SortState } from '../football/logic';

export { nextSort };
export type { SortState };

export const MEMBER_SORT_KEYS = [
  'name',
  'age',
  'role',
  'respect',
  'morale',
  'attachment',
  'availability',
  'relation',
  'years',
] as const;
export type MemberSortKey = (typeof MEMBER_SORT_KEYS)[number];

/** Natural direction of a column on the first click. */
export const MEMBER_SORT_DEFAULT_DIR: Record<MemberSortKey, 'asc' | 'desc'> = {
  name: 'asc',
  age: 'desc',
  role: 'desc',
  respect: 'desc',
  morale: 'desc',
  attachment: 'desc',
  availability: 'desc',
  relation: 'desc',
  years: 'desc',
};

export interface MemberFilter {
  query: string;
  /** null = every level. */
  level: number | null;
  /** null = every faction kind; 'none' = members without a faction. */
  faction: string | null;
  onlyUnavailable: boolean;
}

export const NO_FILTER: MemberFilter = { query: '', level: null, faction: null, onlyUnavailable: false };

export function filterMembers(rows: readonly MemberRowView2[], f: MemberFilter): MemberRowView2[] {
  const q = normalizeText(f.query);
  return rows.filter((r) => {
    if (q !== '' && !normalizeText(r.name).includes(q)) return false;
    if (f.level !== null && r.level !== f.level) return false;
    if (f.faction !== null && (r.factionKind ?? 'none') !== f.faction) return false;
    if (f.onlyUnavailable && !r.injured && !r.suspended) return false;
    return true;
  });
}

export function sortMembers(rows: readonly MemberRowView2[], sort: SortState<MemberSortKey>): MemberRowView2[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  const value = (r: MemberRowView2): number | string => {
    switch (sort.key) {
      case 'name':
        return r.name;
      case 'role':
        return r.level;
      case 'years':
        return r.yearsInGroup;
      default:
        return r[sort.key];
    }
  };
  return rows.slice().sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    const cmp = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number);
    return cmp !== 0 ? sign * cmp : b.respect - a.respect || a.name.localeCompare(b.name);
  });
}

/** Text of a hidden attribute: the exact number once revealed, otherwise a "min-max?" range. */
export function hiddenText(h: HiddenAttributeView): string {
  return h.value !== null ? String(h.value) : `${h.min}-${h.max}?`;
}

/** Levels present in the table, ascending, for the filter. */
export function levelsOf(rows: readonly MemberRowView2[]): number[] {
  return [...new Set(rows.map((r) => r.level))].sort((a, b) => a - b);
}

/** Colour band (0-100 scale) of respect / morale / attachment cells. */
export function percentTone(value: number): 'poor' | 'low' | 'mid' | 'good' | 'high' {
  if (value < 20) return 'poor';
  if (value < 40) return 'low';
  if (value < 60) return 'mid';
  if (value < 80) return 'good';
  return 'high';
}

/** Ids of discipline actions the protagonist can take, in display order. */
export function allowedDiscipline(
  actions: Record<'warn' | 'suspend' | 'demote' | 'expel', boolean>,
): Array<'warn' | 'suspend' | 'demote' | 'expel'> {
  return (['warn', 'suspend', 'demote', 'expel'] as const).filter((a) => actions[a]);
}
