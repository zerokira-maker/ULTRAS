/**
 * View model of the questura and justice screen (sez. 19). Read-only.
 *   getJusticeView(world, data)   heat of the group and the protagonist, DASPO, record, legal fund, questore,
 *                                 trials and lawyers, checks inside the group, material at home,
 *                                 members with a DASPO and what is done for them (bannedViews.ts)
 * Nothing here tells that somebody talks to the questura, let alone who.
 * Labels: law.case.<kind> (protagonist legal record), law.status.<open|closed> are UI keys of the screen.
 */
import { diffDays, type GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { LAWYERS, type Lawyer, type TrialCharge, type TrialOutcome } from '@/data/schemas/justiceBalance';
import type { Group } from '@/sim/group/types';
import { fullName, getProtagonist, isProtagonist } from '@/sim/members/people';
import { getPoliticsView, type PoliticsView } from '@/sim/politics/views';
import { plannerGroup } from '@/sim/support/planBase';
import { getBannedView, ownTreatment, type BannedView } from './bannedViews';
import { checkBlock } from './check';
import { strictChecks } from './heat';
import { hireBlock, lawyerBill } from './lawyers';
import { guiltyChance } from './odds';
import { openTrials } from './trials';
import type { Trial } from './types';
import { fundBlock, fundedGroup, judgedGroup, lawErrorKey, materialKeeper, type LawError } from './who';

export interface JusticeMemberRow {
  id: string;
  name: string;
  heat: number;
  daspoUntil: GameDate | null;
}

/** How the hearing would go today, best first: chance of a guilty verdict (balance lawyers.outlook). */
export const OUTLOOKS = ['excellent', 'good', 'uncertain', 'bad', 'dire'] as const;
export type Outlook = (typeof OUTLOOKS)[number];

export interface LawyerOption {
  lawyer: Lawyer;
  /** What is left to pay to have him: his price less what has been spent on this trial. */
  cost: number;
  /** Shares of `cost`: legal fund, then own pocket (own trial) or treasury. */
  fromFund: number;
  fromRest: number;
  outlook: Outlook;
  current: boolean;
  /** Why he cannot be hired (error.law.*), null when he can. */
  blockKey: string | null;
}

export interface TrialView {
  id: string;
  memberId: string;
  name: string;
  /** The protagonist's own. */
  own: boolean;
  charge: TrialCharge;
  stage: 'investigation' | 'hearing';
  openedOn: GameDate;
  nextOn: GameDate;
  daysLeft: number;
  lawyer: Lawyer;
  outlook: Outlook;
  /** Does the protagonist choose the lawyer? Then `options` has the three of them, else it is empty. */
  decides: boolean;
  options: LawyerOption[];
}

export interface ClosedTrialView {
  id: string;
  name: string;
  own: boolean;
  charge: TrialCharge;
  closedOn: GameDate;
  outcome: TrialOutcome;
  fine: number;
  months: number;
}

export type SuspicionLevel = 'none' | 'some' | 'strong';

/** Only for who judges in the group. */
export interface SecurityView {
  suspicion: SuspicionLevel;
  /** Check in progress. */
  check: { dueOn: GameDate; daysLeft: number } | null;
  /** Why a check cannot start today (error.law.*). */
  blockKey: string | null;
  /** Days a check takes; the answer comes in the inbox. */
  days: number;
  /** Informer being used and until when. */
  fed: { name: string; until: GameDate } | null;
}

/** What a search would find at the home of who keeps the material. */
export interface HomeStockView {
  keeper: { name: string; own: boolean } | null;
  /** Illegal units kept at home. */
  units: number;
  lastOwnSearch: GameDate | null;
}

export interface JusticeView {
  trials: TrialView[];
  closedTrials: ClosedTrialView[];
  /** Moves from the treasury to the legal fund; null when it is not up to the protagonist. */
  fund: { amount: number; blockKey: string | null }[] | null;
  security: SecurityView | null;
  home: HomeStockView | null;
  /** M11: null without a group. */
  banned: BannedView | null;
  protagonist: {
    heat: number;
    /** M11: how the group treats him, while he has a DASPO. */
    treatment: ReturnType<typeof ownTreatment>;
    daspo: { from: GameDate; until: GameDate; reporting: boolean; daysLeft: number } | null;
    record: { id: string; kind: string; openedOn: GameDate; status: 'open' | 'closed'; months: number | null; reporting: boolean | null }[];
    personalMoney: number;
  };
  group: {
    name: string;
    heat: number;
    legalFund: number;
    treasury: number;
    strictChecks: boolean;
    lastSearch: GameDate | null;
  } | null;
  /** M8: measures of the government. */
  politics: PoliticsView;
  questore: { severity: number; since: GameDate; min: number; max: number };
  thresholds: { strictChecks: number; convocation: number; search: number };
  lastConvocation: GameDate | null;
  /** Hottest members of the group and those under DASPO, most heat first. */
  members: JusticeMemberRow[];
}

const blockKeyOf = (e: LawError | null): string | null => e && lawErrorKey(e);

function outlookOf(world: World, data: GameData, trial: Trial, lawyer?: Lawyer): Outlook {
  const guilty = guiltyChance(world, data, trial, lawyer);
  return OUTLOOKS[data.balance.justice.lawyers.outlook.filter((from) => guilty >= from).length]!;
}

function trialView(world: World, data: GameData, trial: Trial): TrialView {
  const { id, memberId, name, charge, openedOn, nextOn, lawyer } = trial;
  const own = isProtagonist(world, memberId);
  const decides = own || typeof judgedGroup(world, data) !== 'string';
  const options = (decides ? LAWYERS : []).map((l): LawyerOption => {
    const { cost, fromFund, fromRest } = lawyerBill(world, data, trial, l);
    return {
      lawyer: l,
      cost,
      fromFund,
      fromRest,
      outlook: outlookOf(world, data, trial, l),
      current: l === lawyer,
      blockKey: blockKeyOf(hireBlock(world, data, trial, l)),
    };
  });
  return {
    id,
    memberId,
    name,
    own,
    charge,
    stage: trial.stage === 'hearing' ? 'hearing' : 'investigation',
    openedOn,
    nextOn,
    daysLeft: Math.max(0, diffDays(world.date, nextOn)),
    lawyer,
    outlook: outlookOf(world, data, trial),
    decides,
    options,
  };
}

/** Latest first. */
function closedViews(world: World, group: Group | null): ClosedTrialView[] {
  return world.law.trials
    .filter((t) => t.stage === 'closed' && (group !== null || isProtagonist(world, t.memberId)))
    .sort((a, b) => (a.nextOn > b.nextOn ? -1 : a.nextOn < b.nextOn ? 1 : 0))
    .flatMap(({ id, memberId, name, charge, nextOn, outcome, fine, months }) =>
      outcome
        ? [{ id, name, own: isProtagonist(world, memberId), charge, closedOn: nextOn, outcome, fine, months }]
        : [],
    );
}

function securityView(world: World, data: GameData): SecurityView | null {
  if (typeof judgedGroup(world, data) === 'string') return null;
  const { suspicion, check, fed } = world.law.security;
  const { some, strong } = data.balance.justice.informer.suspicion.levels;
  return {
    suspicion: suspicion >= strong ? 'strong' : suspicion >= some ? 'some' : 'none',
    check: check && { dueOn: check.dueOn, daysLeft: Math.max(0, diffDays(world.date, check.dueOn)) },
    blockKey: blockKeyOf(checkBlock(world, data)),
    days: data.balance.justice.check.days,
    fed: fed && { name: fed.name, until: fed.until },
  };
}

function homeView(world: World, group: Group): HomeStockView {
  const keeper = world.members[materialKeeper(group) ?? ''];
  let units = 0;
  for (const i of group.inventory) if (i.illegal && i.storage === 'home') units += i.quantity;
  return {
    keeper: keeper ? { name: fullName(keeper), own: isProtagonist(world, keeper.id) } : null,
    units,
    lastOwnSearch: world.law.lastHomeSearch,
  };
}

export function getJusticeView(world: World, data: GameData): JusticeView {
  const p = getProtagonist(world);
  const group = plannerGroup(world);
  const law = data.balance.law;
  const members: JusticeMemberRow[] = (group?.memberIds ?? [])
    .flatMap((id) => {
      const m = world.members[id];
      return m && m.id !== p.id && (m.status.heat >= 1 || m.status.daspo !== null) ? [m] : [];
    })
    .map((m) => ({ id: m.id, name: fullName(m), heat: Math.round(m.status.heat), daspoUntil: m.status.daspo?.until ?? null }))
    .sort((a, b) => b.heat - a.heat || (a.id < b.id ? -1 : 1))
    .slice(0, 12);
  const d = p.status.daspo;
  const funded = fundedGroup(world, data);
  return {
    trials: openTrials(world)
      .filter((t) => group !== null || isProtagonist(world, t.memberId))
      .map((t) => trialView(world, data, t)),
    closedTrials: closedViews(world, group),
    fund:
      typeof funded === 'string'
        ? null
        : data.balance.justice.fundSteps.map((amount) => ({
            amount,
            blockKey: blockKeyOf(fundBlock(funded, amount)),
          })),
    security: securityView(world, data),
    politics: getPoliticsView(world, data),
    home: group && homeView(world, group),
    banned: getBannedView(world, data),
    protagonist: {
      heat: Math.round(p.status.heat),
      treatment: ownTreatment(world, data, p),
      daspo: d && d.until >= world.date ? { from: d.from, until: d.until, reporting: d.reporting, daysLeft: diffDays(world.date, d.until) } : null,
      record: p.legalRecord.map((c) => ({
        id: c.id,
        kind: c.kind,
        openedOn: c.openedOn,
        status: c.status,
        months: c.months ?? null,
        reporting: c.reporting ?? null,
      })),
      personalMoney: Math.round(p.personalMoney),
    },
    group: group
      ? {
          name: group.name,
          heat: Math.round(group.stats.heat),
          legalFund: Math.round(group.legalFund),
          treasury: Math.round(group.treasury),
          strictChecks: strictChecks(data, group),
          lastSearch: world.law.lastSearch[group.id] ?? null,
        }
      : null,
    questore: { severity: Math.round(world.law.questore.severity), since: world.law.questore.since, min: law.questore.min, max: law.questore.max },
    thresholds: { ...law.thresholds },
    lastConvocation: world.law.lastConvocation,
    members,
  };
}
