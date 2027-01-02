/** Pure UI logic of the questura and justice screen. Tested in tests/justiceUi.test.ts. */
import type {
  ClosedTrialView,
  JusticeView,
  LawyerOption,
  Outlook,
  SuspicionLevel,
  TrialView,
} from '@/sim/law/views';
import type { BannedGesture, BannedTreatment } from '@/data/schemas/bannedBalance';
import type { BannedPersonView, BannedView } from '@/sim/law/bannedViews';
import { sharedBlock } from '../fanbases/logic';

export const JUSTICE_TABS = ['situation', 'trials', 'group'] as const;
export type JusticeTab = (typeof JUSTICE_TABS)[number];

export interface JusticeUiState {
  tab: JusticeTab;
  /** Last trial looked at; used only while it is open. */
  trialId: string | null;
}

export const JUSTICE_DEFAULT: JusticeUiState = { tab: 'situation', trialId: null };

/** Somebody has a DASPO, or it would be up to him to do something about it. */
export const showsBanned = (banned: BannedView | null | undefined): banned is BannedView =>
  !!banned && (banned.mode !== 'own' || banned.people.length > 0);

/** The group tab is only for who has something to do there. */
export function openTabs({ security, fund, banned }: Pick<JusticeView, 'security' | 'fund'> & { banned?: BannedView | null }): JusticeTab[] {
  return JUSTICE_TABS.filter((tab) => tab !== 'group' || security !== null || fund !== null || showsBanned(banned));
}

/** What keeps him from a gesture whoever it is for: said once, with the gestures it is about. */
export function sharedNotes(people: readonly Pick<BannedPersonView, 'gestures'>[]): { key: string; kinds: BannedGesture[] }[] {
  const notes = new Map<string, Set<BannedGesture>>();
  for (const { gestures } of people)
    for (const { kind, blockKey } of gestures)
      if (blockKey && blockKey !== 'error.banned.resting') notes.set(blockKey, (notes.get(blockKey) ?? new Set()).add(kind));
  return [...notes].map(([key, kinds]) => ({ key, kinds: [...kinds] }));
}

/** The tab in use, or the first one when he can no longer open it. */
export function currentTab(tab: JusticeTab, open: readonly JusticeTab[]): JusticeTab {
  return open.includes(tab) ? tab : 'situation';
}

/** Up to him, still with the appointed lawyer, and a better one can be hired today. */
export function isWaiting({ decides, lawyer, options }: TrialView): boolean {
  return decides && lawyer === 'appointed' && options.some((o) => !o.current && o.blockKey === null);
}

export const waitingTrials = (trials: readonly TrialView[]): number => trials.filter(isWaiting).length;

/** Own ones first, then the closest date. */
export function sortTrials(trials: readonly TrialView[]): TrialView[] {
  return [...trials].sort(
    (a, b) =>
      Number(b.own) - Number(a.own) || a.nextOn.localeCompare(b.nextOn) || a.id.localeCompare(b.id),
  );
}

/** Newest first. */
export function sortClosed(trials: readonly ClosedTrialView[]): ClosedTrialView[] {
  return [...trials].sort((a, b) => b.closedOn.localeCompare(a.closedOn) || a.id.localeCompare(b.id));
}

/** The chosen one while it is open, else the first that waits for a lawyer, else the first. */
export function pickTrial(sorted: readonly TrialView[], chosenId: string | null): TrialView | null {
  return sorted.find((x) => x.id === chosenId) ?? sorted.find(isWaiting) ?? sorted[0] ?? null;
}

/** Never the colour alone: a mark goes with the words (justiceUi.outlook.<outlook>). */
export const OUTLOOK_MARK: Record<Outlook, string> = {
  excellent: '▲▲',
  good: '▲',
  uncertain: '=',
  bad: '▼',
  dire: '▼▼',
};
export const TREATMENT_MARK: Record<BannedTreatment, string> = { supported: '▲', waiting: '=', forgotten: '▼' };
export const SUSPICION_MARK: Record<SuspicionLevel, string> = { none: '○', some: '◐', strong: '●' };

/** Who pays what is left (justiceUi.pay.<key>). */
export type Payer = 'free' | 'fund' | 'own' | 'treasury' | 'fundAndOwn' | 'fundAndTreasury';

export function payerOf(
  { cost, fromFund, fromRest }: Pick<LawyerOption, 'cost' | 'fromFund' | 'fromRest'>,
  own: boolean,
): Payer {
  if (cost <= 0) return 'free';
  if (fromRest <= 0) return 'fund';
  if (fromFund <= 0) return own ? 'own' : 'treasury';
  return own ? 'fundAndOwn' : 'fundAndTreasury';
}

export interface LawyerCard {
  option: LawyerOption;
  /** Today's one, one that could be hired, or one worth less than today's. */
  kind: 'current' | 'better' | 'worse';
}

/** The options come from the cheapest to the best. */
export function lawyerCards(options: readonly LawyerOption[]): LawyerCard[] {
  const now = options.findIndex((o) => o.current);
  return options.map((option, i) => ({
    option,
    kind: i === now ? 'current' : i > now ? 'better' : 'worse',
  }));
}

/** Reason common to every better lawyer, to be said once. */
export function lawyersBlock(options: readonly LawyerOption[]): string | null {
  const better = lawyerCards(options).filter((c) => c.kind === 'better');
  return sharedBlock(better.map((c) => ({ blockedKey: c.option.blockKey })));
}

export interface FundNote {
  key: string;
  /** Sums it is about; empty: all of them. */
  amounts: number[];
}

/** Why some sums cannot be moved, one line for each reason. */
export function fundNotes(steps: readonly { amount: number; blockKey: string | null }[]): FundNote[] {
  const notes: FundNote[] = [];
  for (const { amount, blockKey } of steps) {
    if (blockKey === null) continue;
    const note = notes.find((n) => n.key === blockKey);
    if (note) note.amounts.push(amount);
    else notes.push({ key: blockKey, amounts: [amount] });
  }
  return notes.map((n) => (n.amounts.length === steps.length ? { ...n, amounts: [] } : n));
}

/** justiceUi.when.<key> */
export function whenKey(daysLeft: number): 'today' | 'tomorrow' | 'days' {
  if (daysLeft <= 0) return 'today';
  return daysLeft === 1 ? 'tomorrow' : 'days';
}

export const trialFocusKey = (id: string) => `trial-${id}`;
export const lawyerFocusKey = (lawyer: string) => `lawyer-${lawyer}`;
