import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import itTexts from '@/i18n/it.json';
import enTexts from '@/i18n/en.json';
import { buildTextCatalog, hasTextKey } from '@/data/textCatalog';
import { LAWYERS, TRIAL_CHARGES, TRIAL_OUTCOMES, type Lawyer } from '@/data/schemas/justiceBalance';
import type { ClosedTrialView, LawyerOption, TrialView } from '@/sim/law/views';
import {
  JUSTICE_TABS,
  OUTLOOK_MARK,
  SUSPICION_MARK,
  currentTab,
  fundNotes,
  isWaiting,
  lawyerCards,
  lawyersBlock,
  openTabs,
  payerOf,
  pickTrial,
  sortClosed,
  sortTrials,
  waitingTrials,
  whenKey,
} from '@/ui/screens/justice/logic';
import { uiStore } from '@/ui/uiStore';

const late = 'error.law.tooLate';
const poor = 'error.law.noMoney';

/** The three lawyers with `now` hired; `blocks`: reasons of the better ones, in order. */
function options(now: Lawyer, ...blocks: (string | null)[]): LawyerOption[] {
  const from = LAWYERS.indexOf(now);
  return LAWYERS.map((lawyer, i) => ({
    lawyer,
    cost: 500 * i,
    fromFund: 0,
    fromRest: 500 * i,
    outlook: 'uncertain',
    current: i === from,
    blockKey: i > from ? (blocks[i - from - 1] ?? null) : 'error.law.notWorse',
  }));
}

const trial = (id: string, change: Partial<TrialView> = {}): TrialView => ({
  id,
  memberId: `m-${id}`,
  name: id,
  own: false,
  charge: 'arrest',
  stage: 'investigation',
  openedOn: '2027-01-01',
  nextOn: '2027-03-01',
  daysLeft: 30,
  lawyer: 'appointed',
  outlook: 'uncertain',
  decides: true,
  options: options('appointed'),
  ...change,
});

describe('tabs', () => {
  it('shows the group tab only to who has something to decide there', () => {
    const fund = [{ amount: 250, blockKey: null }];
    const security = { suspicion: 'none', check: null, blockKey: null, days: 10, fed: null } as const;
    expect(openTabs({ security: null, fund: null })).toEqual(['situation', 'trials']);
    expect(openTabs({ security: null, fund })).toEqual([...JUSTICE_TABS]);
    expect(openTabs({ security, fund: null })).toEqual([...JUSTICE_TABS]);
  });

  it('goes back to the first one when the tab in use is gone', () => {
    expect(currentTab('group', ['situation', 'trials'])).toBe('situation');
    expect(currentTab('trials', ['situation', 'trials'])).toBe('trials');
  });
});

describe('trials waiting for a lawyer', () => {
  it('counts only those he can do something about today', () => {
    expect(isWaiting(trial('a'))).toBe(true);
    expect(isWaiting(trial('a', { options: options('appointed', null, poor) }))).toBe(true);
    expect(isWaiting(trial('a', { options: options('appointed', late, late) }))).toBe(false);
    expect(isWaiting(trial('a', { lawyer: 'trusted', options: options('trusted') }))).toBe(false);
    expect(isWaiting(trial('a', { decides: false, options: [] }))).toBe(false);
    expect(waitingTrials([trial('a'), trial('b', { decides: false, options: [] }), trial('c')])).toBe(2);
    expect(waitingTrials([])).toBe(0);
  });
});

describe('order and choice of the trials', () => {
  const later = trial('later', { nextOn: '2027-05-01' });
  const soon = trial('soon', { nextOn: '2027-02-01', lawyer: 'trusted', options: options('trusted') });
  const mine = trial('mine', { own: true, nextOn: '2027-06-01', lawyer: 'renowned', options: options('renowned') });

  it('puts his own first, then the closest date, without touching the list', () => {
    const list = [later, soon, mine];
    expect(sortTrials(list).map((x) => x.id)).toEqual(['mine', 'soon', 'later']);
    expect(list[0]).toBe(later);
  });

  it('opens the chosen one while it is there, else one that waits for a lawyer, else the first', () => {
    const list = sortTrials([later, soon, mine]);
    expect(pickTrial(list, 'soon')?.id).toBe('soon');
    expect(pickTrial(list, null)?.id).toBe('later');
    expect(pickTrial(list, 'closed-by-now')?.id).toBe('later');
    expect(pickTrial([mine, soon], null)?.id).toBe('mine');
    expect(pickTrial([], 'soon')).toBeNull();
  });

  it('lists the closed ones from the newest', () => {
    const closed = ['2027-01-10', '2027-03-10', '2027-02-10'].map(
      (closedOn) => ({ id: closedOn, closedOn }) as ClosedTrialView,
    );
    expect(sortClosed(closed).map((x) => x.id)).toEqual(['2027-03-10', '2027-02-10', '2027-01-10']);
  });
});

describe('lawyers', () => {
  it('says who pays', () => {
    const pay = (cost: number, fromFund: number, own: boolean) =>
      payerOf({ cost, fromFund, fromRest: cost - fromFund }, own);
    expect(pay(0, 0, true)).toBe('free');
    expect(pay(500, 500, true)).toBe('fund');
    expect([pay(500, 0, true), pay(500, 0, false)]).toEqual(['own', 'treasury']);
    expect([pay(500, 200, true), pay(500, 200, false)]).toEqual(['fundAndOwn', 'fundAndTreasury']);
  });

  it("tells today's one from the better and the worse ones", () => {
    expect(lawyerCards(options('trusted')).map((c) => c.kind)).toEqual(['worse', 'current', 'better']);
    expect(lawyerCards([])).toEqual([]);
  });

  it('says once a reason common to the better ones', () => {
    expect(lawyersBlock(options('appointed', late, late))).toBe(late);
    expect(lawyersBlock(options('appointed', null, poor))).toBeNull();
    expect(lawyersBlock(options('appointed'))).toBeNull();
    // One only: the card says it.
    expect(lawyersBlock(options('trusted', late))).toBeNull();
    expect(lawyersBlock([])).toBeNull();
  });
});

describe('legal fund', () => {
  const steps = (...blocks: (string | null)[]) =>
    blocks.map((blockKey, i) => ({ amount: [250, 500, 1000][i]!, blockKey }));

  it('says which sums cannot be moved, and only the reason when none can', () => {
    expect(fundNotes(steps(null, null, null))).toEqual([]);
    expect(fundNotes(steps(null, poor, poor))).toEqual([{ key: poor, amounts: [500, 1000] }]);
    expect(fundNotes(steps(poor, poor, poor))).toEqual([{ key: poor, amounts: [] }]);
    expect(fundNotes([])).toEqual([]);
  });
});

describe('days left', () => {
  it('has a word for today and for tomorrow', () => {
    expect([-1, 0, 1, 2].map(whenKey)).toEqual(['today', 'today', 'tomorrow', 'days']);
  });
});

describe('marks', () => {
  it('tell the levels apart without the colour', () => {
    for (const marks of [Object.values(OUTLOOK_MARK), Object.values(SUSPICION_MARK)])
      expect(new Set(marks).size).toBe(marks.length);
  });
});

describe('state of the screen', () => {
  it('is kept while other screens are visited', () => {
    const before = uiStore.getState();
    const justice = { tab: 'trials' as const, trialId: 't1' };
    uiStore.setState({ justice, screen: 'justice' });
    uiStore.getState().setScreen('group');
    uiStore.getState().cycleScreen(1);
    uiStore.getState().setScreen('justice');
    expect(uiStore.getState().justice).toEqual(justice);
    uiStore.setState(before);
  });
});

describe('texts of the screen', () => {
  const catalogs = { it: buildTextCatalog(itTexts), en: buildTextCatalog(enTexts) };
  const missing = (keys: string[]) =>
    keys.flatMap((k) =>
      Object.entries(catalogs)
        .filter(([, catalog]) => !hasTextKey(catalog, k))
        .map(([language]) => `${language}: ${k}`),
    );

  it('every fixed key used by the components exists', () => {
    const dir = 'src/ui/screens/justice';
    const source = [...readdirSync(dir).map((f) => `${dir}/${f}`), 'src/ui/screens/JusticeScreen.tsx']
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    const keys = [...source.matchAll(/'((?:justiceUi|justice|error)\.[\w.]+)'/g)].map((m) => m[1]!);
    expect(keys.length).toBeGreaterThan(50);
    expect(missing(keys)).toEqual([]);
  });

  it('every key built from a value exists', () => {
    const each = (prefix: string, values: readonly string[]) => values.map((v) => `${prefix}.${v}`);
    const levels = Object.keys(SUSPICION_MARK);
    expect(
      missing([
        ...each('justiceUi.tab', JUSTICE_TABS),
        ...each('justiceUi.charge', TRIAL_CHARGES),
        ...each('justiceUi.lawyer', LAWYERS),
        ...each('justiceUi.outcome', TRIAL_OUTCOMES),
        ...each('justiceUi.outlook', Object.keys(OUTLOOK_MARK)),
        ...each('justiceUi.next', ['investigation', 'hearing']),
        ...each('justiceUi.when', ['today', 'tomorrow', 'days']),
        ...each('justiceUi.pay', ['free', 'fund', 'own', 'treasury', 'fundAndOwn', 'fundAndTreasury']),
        ...each('justiceUi.security.level', levels),
        ...each('justiceUi.security.meaning', levels),
        ...each('justice.status', ['open', 'closed']),
        ...each('law.case', ['stop', 'arrest', 'daspo', 'search', 'convocation']),
      ]),
    ).toEqual([]);
  });
});
