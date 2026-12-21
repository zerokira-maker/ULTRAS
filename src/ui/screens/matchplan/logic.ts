/** Pure helpers of the match plan screen (testable without React). */
import type { AssignmentRole } from '@/sim/support/types';
import type { CandidateRef } from '@/sim/support/views';

/** Adds `id` to the list, or removes it when present. Returns null when adding would exceed `max`. */
export function toggleId(list: readonly string[], id: string, max: number): string[] | null {
  if (list.includes(id)) return list.filter((x) => x !== id);
  return list.length >= max ? null : [...list, id];
}

/** Moves the entry at `index` by `step` positions (setlist order). Out of range leaves it as is. */
export function moveId(list: readonly string[], index: number, step: -1 | 1): string[] {
  const to = index + step;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return [...list];
  const out = [...list];
  const [item] = out.splice(index, 1);
  out.splice(to, 0, item as string);
  return out;
}

/** The attribute that matters for a slot. */
const SLOT_ATTRIBUTE: Record<AssignmentRole, keyof Pick<CandidateRef, 'flagWaving' | 'rhythm' | 'physique'>> = {
  flagWavers: 'flagWaving',
  drummers: 'rhythm',
  stewards: 'physique',
};

export function slotAttribute(role: AssignmentRole): 'flagWaving' | 'rhythm' | 'physique' {
  return SLOT_ATTRIBUTE[role];
}

/** Candidates of a slot, best at it first (then by name, for a stable order). */
export function sortCandidates(candidates: readonly CandidateRef[], role: AssignmentRole): CandidateRef[] {
  const key = SLOT_ATTRIBUTE[role];
  return [...candidates].sort((a, b) => b[key] - a[key] || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
