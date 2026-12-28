/** Goals: what the panels write. Pure, no React. */
import type { TFunction } from 'i18next';
import type { GoalView } from '@/sim/goals/views';
import { formatCurrency, formatNumber } from '../../format';

type Language = Parameters<typeof formatNumber>[1];

/** Rounded on the side that is not there yet: 29.6 is not 30, and 20.4 is over a limit of 20. */
const amount = (goal: Pick<GoalView, 'unit' | 'atMost'>, n: number, language: Language): string =>
  goal.unit === 'euro' ? formatCurrency(Math.round(n), language) : formatNumber((goal.atMost ? Math.ceil : Math.floor)(n), language);

/** "6 of 10", "at most 1 (0 now)"; null for something that is either done or not. */
export function figureText(t: TFunction, goal: GoalView, language: Language): string | null {
  if (goal.unit === 'done') return null;
  const target = amount(goal, goal.target, language);
  if (goal.value === null) return t(goal.atMost ? 'goalsUi.atMost' : 'goalsUi.toReach', { target });
  return t(goal.atMost ? 'goalsUi.atMostNow' : 'goalsUi.now', { value: amount(goal, goal.value, language), target });
}

/** One more or one less of a list that holds at most `max`: the oldest leaves its place. */
export function togglePick(picked: readonly string[], id: string, max: number): string[] {
  return picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-max);
}
