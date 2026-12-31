/** Pure helpers of the match plan screen (testable without React). */
import type { AssignmentRole } from '@/sim/support/types';
import type { MatchPart } from '@/data/schemas/powersBalance';
import type { CandidateRef, MatchdayPlanView } from '@/sim/support/views';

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

/** A piece of what was chosen: a text of the game, or words as they are (names, banners). */
export type Choice = { key: string; params?: Record<string, string | number> } | { text: string };

const SHOWN_CHANTS = 3;

/** What has been chosen for a part of the match, to be read in one line. Empty: nothing. */
export function choiceOf(view: Pick<MatchdayPlanView, 'plan' | 'candidates' | 'stock'>, part: MatchPart): Choice[] {
  const { plan } = view;
  switch (part) {
    case 'choreography':
      return plan.choreographyId ? [{ key: `choreography.${plan.choreographyId}.name` }] : [];
    case 'setlist': {
      const more = plan.chantSetlist.length - SHOWN_CHANTS;
      const first: Choice[] = plan.chantSetlist.slice(0, SHOWN_CHANTS).map((id) => ({ key: `chant.${id}.name` }));
      return more > 0 ? [...first, { key: 'planOthers.more', params: { count: more } }] : first;
    }
    case 'banners':
      return plan.banners.map((b) => (b.kind === 'group' ? { key: 'matchday.banners.group' } : { text: `«${b.text ?? ''}»` }));
    case 'flagWavers':
    case 'drummers':
    case 'stewards':
      return plan.assignments[part].map((id) => ({ text: view.candidates.find((c) => c.id === id)?.name ?? id }));
    case 'protest':
      return plan.protest ? [{ key: `matchday.protest.${plan.protest}` }] : [];
    case 'arrival':
      return [{ key: `matchday.arrival.${plan.arrival}` }];
    case 'carried':
      return view.stock
        .filter((s) => (plan.carried[s.itemId] ?? 0) > 0)
        .map((s) => ({ key: 'planOthers.carried', params: { type: s.type, count: plan.carried[s.itemId]! } }));
    case 'trip':
      return [];
  }
}
