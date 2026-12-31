/** Pure UI logic of the M2 screens (new game form, attribute colours, role lists). Tested in tests/careerUi.test.ts. */
import type { NewGameSetup } from '@/core/world';
import careerBalance from '@/data/balance/career.json';
import clubsFile from '@/data/world/clubs.json';
import neighbourhoodsFile from '@/data/world/neighbourhoods.json';
import { neighbourhoodsOf, type CityNeighbourhoods } from '@/data/neighbourhoods';
import { ATTRIBUTE_GROUPS, IDEOLOGY_AXES, type Gender, type IdeologyAxis } from '@/data/schemas/people';
import type { RoleOptionView } from '@/sim/career/views';

export { ATTRIBUTE_GROUPS, IDEOLOGY_AXES };

/* ------------------------------------------------------------ new game form */

type OccupationConfig = { ageRange: { min: number; max: number } };
const OCCUPATIONS = careerBalance.occupations as Record<string, OccupationConfig>;
const PROTAGONIST = careerBalance.protagonist;

export const AGE_RANGE = { ...PROTAGONIST.age };
export const DEFAULT_AGE = PROTAGONIST.defaultAge;
export const DEFAULT_OCCUPATION = PROTAGONIST.defaultOccupation;
/** Intensity (0-100) of the three levels offered when the axis is not apolitical. */
export const INTENSITY_LEVELS = { low: 20, medium: 50, high: 80 } as const;
export type IntensityLevel = keyof typeof INTENSITY_LEVELS;
export const APOLITICAL_INTENSITY = PROTAGONIST.defaultIdeology.intensity;

export const occupationIds = (): string[] => Object.keys(OCCUPATIONS);

export function occupationFitsAge(occupation: string, age: number): boolean {
  const cfg = OCCUPATIONS[occupation];
  return cfg !== undefined && age >= cfg.ageRange.min && age <= cfg.ageRange.max;
}

export type PartnerChoice = 'none' | Gender;

/** The question is not asked to who is too young for it (balance career.json partner.minAge). */
export function canHavePartner(age: number | null): boolean {
  return age !== null && age >= careerBalance.partner.minAge;
}

export interface NewGameForm {
  clubId: string | null;
  firstName: string;
  lastName: string;
  gender: Gender;
  ageText: string;
  occupation: string;
  city: string;
  neighbourhood: string;
  /** Single, or in a couple with somebody of that gender. */
  partner: PartnerChoice;
  axis: IdeologyAxis;
  intensity: IntensityLevel;
}

export function defaultForm(): NewGameForm {
  return {
    clubId: null,
    firstName: '',
    lastName: '',
    gender: 'm',
    ageText: String(DEFAULT_AGE),
    occupation: DEFAULT_OCCUPATION,
    city: '',
    neighbourhood: '',
    partner: 'none',
    axis: 'apolitical',
    intensity: 'medium',
  };
}

export function parseAge(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= AGE_RANGE.min && n <= AGE_RANGE.max ? n : null;
}

/** i18n error key of the character step, or null when valid (same keys as the worker's rejections). */
export function characterError(form: NewGameForm): string | null {
  const age = parseAge(form.ageText);
  if (age === null) return 'error.career.invalidAge';
  if (!occupationFitsAge(form.occupation, age)) return 'error.career.occupationAge';
  return null;
}

/**
 * Neighbourhoods of the city the protagonist will live in (the typed one, or
 * the club's when empty); null when there is nothing to choose from.
 */
export function neighbourhoodChoices(form: NewGameForm): CityNeighbourhoods | null {
  const city = form.city.trim() || clubsFile.clubs.find((c) => c.id === form.clubId)?.city;
  return city ? neighbourhoodsOf(neighbourhoodsFile, clubsFile.clubs, city) : null;
}

/** i18n key of a generic zone id, or null for a real neighbourhood name (shown as is). */
export function neighbourhoodZoneKey(value: string): string | null {
  return neighbourhoodsFile.generic.includes(value) ? `neighbourhood.${value}` : null;
}

/** Builds the worker setup: empty text fields stay undefined so the engine generates / defaults them. */
export function buildSetup(form: NewGameForm): NewGameSetup {
  const age = parseAge(form.ageText) ?? DEFAULT_AGE;
  const known = neighbourhoodChoices(form);
  // The club spelling of a known city, so that "roma" is not taken for another city.
  const city = form.city.trim() && known ? known.city : form.city.trim();
  // A choice left over from another city is dropped.
  const neighbourhood = known?.options.includes(form.neighbourhood) ? form.neighbourhood : '';
  const protagonist: NonNullable<NewGameSetup['protagonist']> = {
    gender: form.gender,
    age,
    occupation: form.occupation,
    ideology: {
      axis: form.axis,
      intensity: form.axis === 'apolitical' ? APOLITICAL_INTENSITY : INTENSITY_LEVELS[form.intensity],
    },
  };
  if (form.partner !== 'none' && canHavePartner(age)) protagonist.partner = { gender: form.partner };
  if (form.firstName.trim()) protagonist.firstName = form.firstName.trim();
  if (form.lastName.trim()) protagonist.lastName = form.lastName.trim();
  if (city || neighbourhood) {
    protagonist.residence = {
      ...(city ? { city } : {}),
      ...(neighbourhood ? { neighbourhood } : {}),
    };
  }
  return { ...(form.clubId ? { followedClubId: form.clubId } : {}), protagonist };
}

/* -------------------------------------------------------------- role options */

export function canApply(role: RoleOptionView): boolean {
  return role.blockers.length === 0 && !role.applied && !role.held;
}

export type RoleState = 'held' | 'past' | 'applied' | 'open' | 'below' | 'locked' | 'ladder';

/** Where a role of the tree stands for him. A step he is past, or an office he has had, is done. */
export function stateOf(role: RoleOptionView): RoleState {
  if (role.current) return 'held';
  if (role.applied) return 'applied';
  if (canApply(role)) return 'open';
  if (role.past || role.held) return 'past';
  if (role.blockers.includes('below')) return 'below';
  return role.blockers.includes('notApplicable') ? 'ladder' : 'locked';
}

const LACKS = ['requiresRole', 'respect', 'daysInGroup', 'window', 'money', 'cooldown', 'noVacancy', 'noGroup', 'expelled', 'barred'] as const;
export type Lack = (typeof LACKS)[number];

/** What is missing to apply, the hardest things first. */
export function lacks(role: RoleOptionView): Lack[] {
  return LACKS.filter((b) => role.blockers.includes(b));
}

/** The states drawn in the tree: a closed role he is close to stands apart. */
export type TreeState = RoleState | 'near';

/** The way to it is open (he has a role that leads there) and only respect, time, money or a free place are missing. */
export function isNear(role: RoleOptionView, requirements: number): boolean {
  if (stateOf(role) !== 'locked') return false;
  const missing = lacks(role);
  const mendable: readonly Lack[] = ['respect', 'daysInGroup', 'window', 'money', 'noVacancy'];
  return missing.length > 0 && missing.length < requirements && missing.every((b) => mendable.includes(b));
}

/** The next step from his role: what he has asked for, then what he can ask for, then what is closest. Null at the top. */
export function nextStep(roles: readonly RoleOptionView[], after: readonly string[]): RoleOptionView | null {
  const order: readonly RoleState[] = ['applied', 'open', 'ladder', 'locked'];
  const rank = (r: RoleOptionView) => order.indexOf(stateOf(r)) * 100 + lacks(r).length;
  return (
    roles
      .filter((r) => stateOf(r) === 'applied' || (after.includes(r.roleId) && order.includes(stateOf(r))))
      .sort((a, b) => rank(a) - rank(b) || a.level - b.level || a.order - b.order)[0] ?? null
  );
}
