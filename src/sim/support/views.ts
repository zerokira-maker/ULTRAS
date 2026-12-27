/**
 * View models of the matchday (read-only, never draw RNG): the match plan screen and
 * the live curva panel.
 *
 *   getMatchdayPlanView(world, data, matchId?)   default: next followed-club match within the horizon
 *   getCurvaPanelView(world, data)               the panel of the match being played live
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { BannerTopic, PanelAction, ProtestType } from '@/data/schemas/matchdayBalance';
import { BANNER_TOPICS, PANEL_ACTIONS, PROTEST_TYPES } from '@/data/schemas/matchdayBalance';
import type { MeasureKind } from '@/data/schemas/politicsBalance';
import type { ChantType, ChoreographyKind, Authorization } from '@/data/schemas/matchday';
import { clubDef } from '@/sim/football/defs';
import { allMatches } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { memberLevel } from '@/sim/career/roles';
import { fullName } from '@/sim/members/people';
import { guestsOut, measuresFor } from '@/sim/politics/measures';
import { prepDays } from '@/sim/club/agreements';
import { sectorClosed } from '@/sim/club/sector';
import { computeSupportIndex, supportIndexForMatch, supportTermsFor, baseSupportTerms } from './index';
import { bannerRiskHint } from './banners';
import { intendedFor } from './brought';
import { chantDef, knowledgeOf } from './chants';
import { choreographyOdds, readyBy } from './choreography';
import { actionBlock } from './panel';
import { itemConfiscationChance, pyroLeft } from './carried';
import { equipmentNeed, unitsOf, type Units } from '@/sim/group/equipment';
import { strictChecks } from '@/sim/law/heat';
import { weatherImpact, type WeatherImpact } from '@/sim/weather/effects';
import { matchWeatherView, type WeatherView } from '@/sim/weather/views';
import { daysBetween, clubRelation, followedSideOf, isFollowedClub, plannerGroup } from './planBase';
import { canEditPart, isPlanLocked, type PlanPart } from './plan';
import { ARRIVALS, type Arrival, type AssignmentRole, type BannerEntry, type PrematchOutcome } from './types';

type Hint = 'low' | 'medium' | 'high';

export interface PlanMatchRef {
  matchId: string;
  date: string;
  kickoff: string;
  opponentName: string;
  home: boolean;
  /** M8: the away fans are forbidden to travel (ours, when we play away). */
  guestsOut: boolean;
  /** M8: measures of the government our curva feels that day. */
  measures: { kind: MeasureKind; until: string }[];
  /** Null: too early for a forecast. */
  weather: WeatherView | null;
  /** What the weather as known today, the hour and the day take away. */
  impact: WeatherImpact;
}

export interface ChoreographyOption {
  id: string;
  kind: ChoreographyKind;
  cost: number;
  people: number;
  prepDays: number;
  readyBy: string;
  authorization: Authorization;
  illegal: boolean;
  materials: { id: string; qty: number }[];
  /** Failure risk hint and the factors behind it (0-1). */
  risk: Hint;
  staff: number;
  readiness: number;
  materialsCover: number;
  authorized: number;
  /** Risk that comes from the weather alone, null when it hardly matters. */
  weatherRisk: 'medium' | 'high' | null;
  /** Expected IT points added by the choreography term. */
  itGain: number;
}

export interface ChantOption {
  id: string;
  type: ChantType;
  offensive: boolean;
  difficulty: number;
  energy: number;
  /** 0-100. */
  knowledge: number;
  /** 1-based position in the setlist, null = not in it. */
  position: number | null;
}

export interface CandidateRef {
  id: string;
  name: string;
  flagWaving: number;
  rhythm: number;
  physique: number;
  discipline: number;
  /** Highest level among its roles. */
  level: number;
}

/** A stack of the group stock offered to the plan (labels item.type.<type>, item.storage.<storage>). */
export interface StockOption {
  itemId: string;
  type: string;
  quantity: number;
  illegal: boolean;
  storage: 'hq' | 'home';
  /** Gate risk hint for illegal items at the current heat / relation (normal arrival). */
  risk: Hint;
}

export interface MatchdayPlanView {
  /** Matches that can be planned (followed club, unplayed, within the horizon), soonest first. */
  matches: PlanMatchRef[];
  match: PlanMatchRef | null;
  /** Why the plan cannot be edited, null = editable. */
  lockedReason: 'locked' | 'sectorClosed' | 'tripBanned' | 'noGroup' | 'tooFar' | null;
  /** Which parts the protagonist may edit (balance matchday.access). */
  access: Record<PlanPart, boolean>;
  plan: {
    choreographyId: string | null;
    chantSetlist: string[];
    banners: BannerEntry[];
    assignments: Record<AssignmentRole, string[]>;
    protest: ProtestType | null;
    arrival: Arrival;
    /** M5: item id -> units brought (setCarried). */
    carried: Record<string, number>;
    /** M8: he chose flags, drums and megaphones himself; else `carried` has what goes by itself. */
    equipmentChosen: boolean;
  };
  /** M5: the planner group's stock (what can be carried), sorted by id. */
  stock: StockOption[];
  /** M8: flags, drums and megaphones that serve with these assignments. */
  equipmentNeed: Units;
  choreographies: ChoreographyOption[];
  chants: ChantOption[];
  candidates: CandidateRef[];
  limits: {
    setlist: number;
    banners: number;
    messageBanners: number;
    bannerLength: number;
    assignments: Record<AssignmentRole, number>;
    needed: { flagWavers: number; stewards: number };
    /** M5: most units of one stack that can be carried. */
    maxCarried: number;
  };
  topics: { topic: BannerTopic; risk: Hint }[];
  protests: ProtestType[];
  arrivals: readonly Arrival[];
  /** IT preview (0-100): without the plan and with it. */
  it: { base: number; planned: number };
  clubRelation: number;
  groupHeat: number;
  prematch: PrematchOutcome | null;
}

function matchRef(world: World, data: GameData, m: Match): PlanMatchRef {
  const home = m.home === world.followedClubId;
  return {
    matchId: m.id,
    date: m.date,
    kickoff: m.kickoff,
    opponentName: clubDef(data, home ? m.away : m.home).name,
    home,
    guestsOut: guestsOut(world, data, m),
    measures: measuresFor(world, data, m).map(({ kind, until }) => ({ kind, until })),
    weather: matchWeatherView(world, data, m),
    impact: weatherImpact(world, data, m, home && !m.neutral ? 'home' : 'away'),
  };
}

export function getMatchdayPlanView(world: World, data: GameData, matchId?: string): MatchdayPlanView {
  const cfg = data.balance.matchday;
  const found = [...allMatches(world)]
    .filter(({ match: m }) => m.result === null && m.date >= world.date && isFollowedClub(world, m))
    .map(({ match }) => match)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
  const horizon = found.filter((m) => daysBetween(world.date, m.date) <= cfg.plan.horizonDays);
  const target = (matchId ? found.find((m) => m.id === matchId) : undefined) ?? horizon[0] ?? found[0];
  const group = plannerGroup(world);
  const ctx = { world, data };
  const access = {
    choreography: canEditPart(ctx, 'choreography'),
    setlist: canEditPart(ctx, 'setlist'),
    banners: canEditPart(ctx, 'banners'),
    assignments: canEditPart(ctx, 'assignments'),
    protest: canEditPart(ctx, 'protest'),
    carried: canEditPart(ctx, 'carried'),
  };
  const plan = target ? world.matchdayPlans[target.id] : undefined;
  const empty = {
    choreographyId: null,
    chantSetlist: [] as string[],
    banners: [] as BannerEntry[],
    assignments: { flagWavers: [], drummers: [], stewards: [] } as Record<AssignmentRole, string[]>,
    protest: null,
    arrival: 'normal' as Arrival,
    carried: {} as Record<string, number>,
    equipmentChosen: false,
  };
  const closed = target !== undefined && sectorClosed(world, target);
  const banned = target !== undefined && followedSideOf(world, target) === 'away' && guestsOut(world, data, target);
  const lockedReason: MatchdayPlanView['lockedReason'] = !target
    ? 'tooFar'
    : closed
      ? 'sectorClosed'
      : banned
        ? 'tripBanned'
        : isPlanLocked(ctx, target.id)
        ? 'locked'
        : !group
          ? 'noGroup'
          : daysBetween(world.date, target.date) > cfg.plan.horizonDays
            ? 'tooFar'
            : null;

  const side = target ? followedSideOf(world, target) : 'home';
  const base = target ? baseSupportTerms(world, data, target, side) : null;
  const present = base?.present ?? 0;
  const choreographies: ChoreographyOption[] = [];
  const { warn } = data.balance.weather.effects;
  if (target) {
    const probe = plan ?? {
      ...empty,
      matchId: target.id,
      updatedOn: world.date,
      choreographySetOn: null,
      choreographyCustom: { design: null, colours: null, text: null },
      travel: null,
      prematch: null,
      live: null,
      settled: false,
    };
    for (const def of data.content.choreographies.choreographies) {
      // Preparation counts from today for a choreography not chosen yet.
      const asChosen = probe.choreographyId === def.id ? probe : { ...probe, choreographySetOn: world.date };
      const o = choreographyOdds(world, data, target, asChosen, def, present);
      const days = prepDays(world, data, def.prepDays);
      choreographies.push({
        id: def.id,
        kind: def.kind,
        cost: o.cost,
        people: def.people,
        prepDays: days,
        readyBy: readyBy(days, target.date),
        authorization: def.authorization,
        illegal: def.illegal,
        materials: def.materials,
        risk: o.hint,
        staff: o.staff,
        readiness: o.readiness,
        materialsCover: o.materials,
        authorized: o.pAuthorized,
        weatherRisk: o.weather >= warn.high ? 'high' : o.weather >= warn.medium ? 'medium' : null,
        itGain: Math.round(def.itImpact * o.expected * data.balance.support.weights.choreography * 10) / 10,
      });
    }
  }
  const setlist = plan?.chantSetlist ?? [];
  const chants: ChantOption[] = data.content.chants.chants.map((c) => ({
    id: c.id,
    type: c.type,
    offensive: c.category === 'offensive',
    difficulty: c.difficulty,
    energy: c.energy,
    knowledge: Math.round(knowledgeOf(world, data, c.id)),
    position: setlist.includes(c.id) ? setlist.indexOf(c.id) + 1 : null,
  }));
  const candidates: CandidateRef[] = (group?.memberIds ?? [])
    .map((id) => world.members[id])
    .filter((m) => m !== undefined)
    .map((m) => ({
      id: m.id,
      name: fullName(m),
      flagWaving: m.attributes.flagWaving,
      rhythm: m.attributes.rhythm,
      physique: m.attributes.physique,
      discipline: m.attributes.discipline,
      level: memberLevel(data, m),
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  let it = { base: 0, planned: 0 };
  if (target && (closed || banned)) {
    // Nothing in the plan reaches the stand: when it is closed the choice of the curva alone counts.
    const value = supportIndexForMatch(world, data, target)[side];
    it = { base: value, planned: value };
  } else if (target) {
    const sup = data.balance.support;
    const planned = supportTermsFor(world, data, target, side);
    it = {
      base: computeSupportIndex(sup, { ...planned, choreography: 0, coordination: base?.coordination ?? 0, presence: base?.presence ?? 0, flags: base?.flags ?? 0 }),
      planned: computeSupportIndex(sup, planned),
    };
  }

  return {
    matches: horizon.map((m) => matchRef(world, data, m)),
    match: target ? matchRef(world, data, target) : null,
    lockedReason,
    access,
    plan: plan
      ? {
          choreographyId: plan.choreographyId,
          chantSetlist: plan.chantSetlist,
          banners: plan.banners,
          assignments: plan.assignments,
          protest: plan.protest,
          arrival: plan.arrival,
          carried: group ? intendedFor(data, group, plan) : {},
          equipmentChosen: plan.equipmentChosen,
        }
      : { ...empty, carried: group ? intendedFor(data, group) : {} },
    stock: (group?.inventory ?? []).map((i) => {
      const p = itemConfiscationChance(data, i, group?.stats.heat ?? 0, group ? clubRelation(world, group.id) : 0, 1, false, strictChecks(data, group ?? null));
      const h = data.balance.matchday.banners;
      return {
        itemId: i.id,
        type: i.type,
        quantity: i.quantity,
        illegal: i.illegal,
        storage: i.storage,
        risk: (p >= h.hintHigh ? 'high' : p >= h.hintMedium ? 'medium' : 'low') as Hint,
      };
    }),
    equipmentNeed: group ? equipmentNeed(data, group, plan?.assignments) : unitsOf(() => 0),
    choreographies,
    chants,
    candidates,
    limits: {
      setlist: cfg.plan.maxSetlist,
      banners: cfg.plan.maxBanners,
      messageBanners: cfg.plan.maxMessageBanners,
      bannerLength: cfg.plan.bannerMaxLength,
      assignments: cfg.plan.assignmentLimits,
      needed: cfg.plan.assignmentNeeded,
      maxCarried: data.balance.items.maxCarried,
    },
    topics: BANNER_TOPICS.map((topic) => ({ topic, risk: bannerRiskHint(data, topic) })),
    protests: [...PROTEST_TYPES],
    arrivals: ARRIVALS,
    it,
    clubRelation: group ? Math.round(clubRelation(world, group.id)) : 0,
    groupHeat: group ? Math.round(group.stats.heat) : 0,
    prematch: plan?.prematch ?? null,
  };
}

/* --------------------------------------------------------------------- panel */

export interface PanelActionView {
  action: PanelAction;
  energy: number;
  /** Minutes before it can be used again (0 = ready). */
  cooldown: number;
  /** i18n error key if it cannot be used now, else null. */
  blocked: string | null;
  risk: Hint;
}

export interface CurvaPanelView {
  /** False when there is no live match or the panel is not available for it (no plan group). */
  available: boolean;
  /** Protagonist level too low (balance matchday.access.panel). */
  forbidden: boolean;
  /** M7: the sector is closed, the curva is not there to do anything. */
  closed: boolean;
  /** M8: our trip was forbidden, nobody of ours is there. */
  banned: boolean;
  side: 'home' | 'away';
  energy: number;
  level: number;
  /** 0-100. */
  tension: number;
  actions: PanelActionView[];
  /** Chants: setlist first (in order), then the rest of the library. */
  chants: (ChantOption & { next: boolean; /** i18n error key if this chant cannot be launched now. */ blocked: string | null })[];
  rivalChantActive: boolean;
  choreography: { id: string; launched: boolean; failed: boolean } | null;
  topics: { topic: BannerTopic; risk: Hint }[];
  /** Counters for the summary strip. */
  used: { pyro: number; protestPoints: number };
  /** M5: units of carried pyro still available. */
  pyroLeft: number;
  /** Max characters of an improvised banner. */
  bannerLength: number;
}

export function getCurvaPanelView(world: World, data: GameData): CurvaPanelView {
  const cfg = data.balance.matchday;
  const s = world.liveMatch;
  const p = s?.panel;
  const forbidden = memberLevel(data, world.members[world.protagonistId] ?? { roles: [] }) < cfg.access.panel;
  if (!s || !p) {
    return {
      available: false,
      forbidden,
      closed: s?.curvaOut !== undefined,
      banned: s?.guestsOut === true && s.away.clubId === world.followedClubId,
      side: 'home',
      energy: 0,
      level: 0,
      tension: 0,
      actions: [],
      chants: [],
      rivalChantActive: false,
      choreography: null,
      topics: [],
      used: { pyro: 0, protestPoints: 0 },
      pyroLeft: 0,
      bannerLength: cfg.plan.bannerMaxLength,
    };
  }
  const own = s[p.side].curva;
  const actions: PanelActionView[] = PANEL_ACTIONS.map((action) => {
    const a = cfg.panel.actions[action];
    const cd = Math.max(0, (p.cooldowns[action] ?? 0) - s.minutesPlayed);
    const energy =
      action === 'chant'
        ? (chantDef(data, p.setup.setlist[p.setlistIndex % Math.max(1, p.setup.setlist.length)] ?? '')?.energy ?? a.energy)
        : a.energy;
    return {
      action,
      energy,
      cooldown: cd,
      blocked: actionBlock(cfg, s, action, energy),
      risk: cfg.panel.actionRisk[action],
    };
  });
  const nextId = p.setup.setlist.length > 0 ? p.setup.setlist[p.setlistIndex % p.setup.setlist.length] : null;
  const inList = new Set(p.setup.setlist);
  const options = data.content.chants.chants.map((c) => ({
    id: c.id,
    type: c.type,
    offensive: c.category === 'offensive',
    difficulty: c.difficulty,
    energy: c.energy,
    knowledge: Math.round(knowledgeOf(world, data, c.id)),
    position: inList.has(c.id) ? p.setup.setlist.indexOf(c.id) + 1 : null,
    next: c.id === nextId,
    blocked: actionBlock(cfg, s, 'chant', c.energy),
  }));
  options.sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
  return {
    available: true,
    forbidden,
    closed: false,
    banned: false,
    side: p.side,
    energy: Math.round(own.energy),
    level: Math.round(own.level),
    tension: Math.round(p.tension),
    actions,
    chants: options,
    rivalChantActive: p.rivalChantUntil !== null && p.rivalChantUntil >= s.minutesPlayed && !p.answered,
    choreography: p.setup.choreographyId
      ? { id: p.setup.choreographyId, launched: p.choreographyLaunched, failed: p.setup.choreographyStrength <= 0 }
      : null,
    topics: BANNER_TOPICS.map((topic) => ({ topic, risk: bannerRiskHint(data, topic) })),
    used: { pyro: p.summary.pyroUsed, protestPoints: p.summary.protestPoints },
    pyroLeft: pyroLeft(p),
    bannerLength: cfg.plan.bannerMaxLength,
  };
}
