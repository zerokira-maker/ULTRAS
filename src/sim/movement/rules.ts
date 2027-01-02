/**
 * National campaigns against modern football: what can be done and how it would go. Pure reads and lots: campaign.ts acts on
 * them, views.ts shows them. Formulas: header of src/data/schemas/movementBalance.ts. No orientation enters anywhere.
 *
 *   running(world) / ourMovement(world)   the campaign under way / only when it is of the protagonist's group
 *   causesNow(world, data)                what there is to fight against today, with the measure behind it
 *   movementBlock(world, data)            why none can be started (error.movement.<key>), null = it can
 *   boardLean(...)                        utility of each voter without noise, >= 0 is a yes
 *   curvaShare(world, m)                  share of our curva that is in it
 *   supportLoss(world, data, match)       points of the support index a home match costs, >= 0
 *   joinChance / outcomeScore             one fanbase this week / the end
 *   movementParams(world)                 {cause}, while there is a campaign or after the last one
 */
import { addDays, diffDays, month, weekday, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import type { MovementCause } from '@/data/schemas/movementBalance';
import { votersFor } from '@/sim/career/votes';
import { hasAgreement } from '@/sim/club/agreements';
import { clubGroup } from '@/sim/club/who';
import { followedGroups, sizeOf } from '@/sim/curva/queries';
import { isEveningKickoff } from '@/sim/football/fixtures';
import { clamp, lot, round1 } from '@/sim/football/math';
import { allMatches } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { honourPull } from '@/sim/group/honour';
import { protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getRelation } from '@/sim/members/relations';
import { getRivalry } from '@/sim/rivals/relations';
import type { Movement } from './types';

export const MOVEMENT_ERRORS = ['notMember', 'role', 'leaderOnly', 'on', 'clubCampaign', 'season', 'noCause', 'tooLate', 'none'] as const;
export type MovementError = (typeof MOVEMENT_ERRORS)[number];
const ERR = ['error', 'movement'].join('.');
export const movementErrorKey = (e: MovementError): string => `${ERR}.${e}`;

/* ---------------------------------------------------------------- state */

export function running(world: World): Movement | null {
  const m = world.movement?.campaign;
  return m?.stage === 'on' ? m : null;
}

export function ourMovement(world: World): Movement | null {
  const m = running(world);
  return m && m.groupId === protagonistGroupId(world) ? m : null;
}

/* --------------------------------------------------------------- causes */

export interface CauseNow {
  cause: MovementCause;
  measureId: string | null;
}

/** First day on which prices or hours are talked about this season. */
function airFrom(world: World, data: GameData): GameDate {
  const { months } = data.balance.movement.causes.air;
  const m = months[Math.floor(lot(world.seed, world.season, lotKey('movement', 'airMonth')) * months.length)]!;
  return `${m >= 7 ? world.season : world.season + 1}-${String(m).padStart(2, '0')}-01`;
}

/** Our matches of the next days in the evening or in midweek. */
function awkwardMatches(world: World, data: GameData): number {
  const last = addDays(world.date, data.balance.movement.causes.tv.days);
  let n = 0;
  for (const { match: m } of allMatches(world)) {
    if ((m.home !== world.followedClubId && m.away !== world.followedClubId) || m.result || m.date < world.date || m.date > last) continue;
    if (isEveningKickoff(data, m.kickoff) || ![0, 6].includes(weekday(m.date))) n += 1;
  }
  return n;
}

function inTheAir(world: World, data: GameData): MovementCause | null {
  const { air, tv } = data.balance.movement.causes;
  const since = diffDays(airFrom(world, data), world.date);
  if (since < 0 || since > air.days) return null;
  const u = lot(world.seed, world.season, lotKey('movement', 'air'));
  // Who already pays less has nothing to ask for.
  if (u < air.prices) return hasAgreement(world, clubGroup(world)?.id, 'tickets') ? null : 'prices';
  return u < air.prices + air.tv && awkwardMatches(world, data) >= tv.matches ? 'tv' : null;
}

/** The measures of the government first: they are for everybody, and they end. */
export function causesNow(world: World, data: GameData): CauseNow[] {
  const { measures, minLeft } = data.balance.movement.causes;
  const out: CauseNow[] = [];
  for (const cause of ['card', 'guests'] as const) {
    const m = world.politics.measures.find((x) => measures[cause].includes(x.kind) && diffDays(world.date, x.until) >= minLeft);
    if (m) out.push({ cause, measureId: m.id });
  }
  const other = inTheAir(world, data);
  if (other) out.push({ cause: other, measureId: null });
  return out;
}

/* ----------------------------------------------------------------- when */

const lastDay = (world: World, data: GameData): GameDate => `${world.season + 1}-${data.balance.movement.lastDay}`;

/** The day it would end: as long as drawn, not past the end of the season; against a measure, while there is still some of it. */
export function endOf(world: World, data: GameData, measureId: string | null): GameDate {
  const { minDays, maxDays } = data.balance.movement;
  const drawn = minDays + Math.floor(lot(world.seed, world.date, lotKey('movement', 'days')) * (maxDays - minDays + 1));
  const measure = world.politics.measures.find((m) => m.id === measureId);
  const useful = measure ? diffDays(world.date, measure.until) - Math.round(data.balance.movement.causes.minLeft / 2) : drawn;
  const end = addDays(world.date, Math.max(minDays, Math.min(drawn, useful)));
  const last = lastDay(world, data);
  return end > last ? last : end;
}

/** `idea`: the one he has just been asked about does not stand in its own way. */
export function movementBlock(world: World, data: GameData): MovementError | null {
  const cfg = data.balance.movement;
  const s = world.movement;
  if (s?.campaign && s.campaign.stage !== 'idea') return 'on';
  if (world.clubAffairs?.campaign) return 'clubCampaign';
  if (s?.usedSeason === world.season) return 'season';
  if (!cfg.months.includes(month(world.date)) || diffDays(world.date, lastDay(world, data)) < cfg.minDays) return 'tooLate';
  return causesNow(world, data).length === 0 ? 'noCause' : null;
}

/* ------------------------------------------------------------------ who */

export interface LeaningVoter {
  id: string;
  /** >= 0: for it. */
  utility: number;
}

export function boardLean(world: World, data: GameData, group: Group, proposerId: string): LeaningVoter[] {
  const cfg = data.balance.movement.vote;
  return votersFor(world, data, group.id, ROLE.groupLeader, 'board').map(({ id }) => {
    if (id === proposerId) return { id, utility: Infinity };
    const determination = world.members[id]?.attributes.determination ?? 10;
    return { id, utility: cfg.base + (cfg.determination * (determination - 10)) / 10 + (cfg.relation * getRelation(world, id, proposerId)) / 100 };
  });
}

export function curvaShare(world: World, m: Movement): number {
  const groups = followedGroups(world);
  const all = groups.reduce((sum, g) => sum + sizeOf(g), 0);
  const inIt = groups.filter((g) => g.id === m.groupId || m.groups.includes(g.id)).reduce((sum, g) => sum + sizeOf(g), 0);
  return all > 0 ? inIt / all : 0;
}

/** own: what our group weighs by itself. */
export const curvaWeight = (world: World, data: GameData, m: Movement): number => {
  const { own } = data.balance.movement.pressure;
  return own + (1 - own) * curvaShare(world, m);
};

/* -------------------------------------------------------------- effects */

export function supportLoss(world: World, data: GameData, match: Pick<Match, 'home' | 'neutral'>): number {
  const m = running(world);
  if (!m || match.neutral || match.home !== world.followedClubId) return 0;
  return round1(data.balance.movement.support.points * curvaWeight(world, data, m));
}

export function joinChance(world: World, data: GameData, m: Movement, group: Group, clubId: string): number {
  const cfg = data.balance.movement.join;
  return clamp(
    cfg.base +
      cfg.honour * honourPull(data, group) +
      cfg.relation * (getRivalry(world, data, world.followedClubId, clubId).value / 100) +
      cfg.reputation * ((group.stats.reputation - 50) / 50) +
      cfg.bandwagon * (m.support / 100),
    cfg.min,
    cfg.max,
  );
}

/** Without the luck. */
export function outcomeScore(data: GameData, m: Movement, group: Group): number {
  const cfg = data.balance.movement.outcome;
  return (cfg.pressure * m.pressure + cfg.support * m.support - cfg.wear * m.wear) / 100 + cfg.honour * honourPull(data, group);
}

/* ---------------------------------------------------------------- texts */

const CAUSE = ['movementUi', 'cause'].join('.');
/** A noun phrase with its article: in Italian it always follows «contro». */
export const causeParam = (cause: MovementCause): string => `$t(${CAUSE}.${cause})`;

export function movementParams(world: Pick<World, 'movement'>): TextParams {
  const s = world.movement;
  const cause = s?.campaign?.cause ?? s?.last?.cause;
  return cause ? { cause: causeParam(cause) } : {};
}
