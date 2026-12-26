/**
 * Choreography outcome (sez. 20.1) and its contribution to the support index.
 *
 * Odds (balance matchday.choreography), for a choreography def D and a match:
 *   staff      = min(1, expected present / D.people)
 *   readiness  = min(1, days since chosen / D.prepDays); prepDays are fewer with a workshop (hq)
 *                and with a storage agreement, that lowers the cost too
 *   cost       = D.cost, or our share of it when the whole curva prepares it (sim/curva/common.ts)
 *   materials  = min(1, group treasury / cost)
 *   pBase      = clamp(baseSuccess + staffW (staff-1) + prepW (readiness-1) + matW (materials-1)
 *                      - weatherW * sensitivity * severity + common decision, 0, maxSuccess)
 *   pAuth      = club approval (relation, or an agreement) * questura approval (group heat); denied = failed
 *   pStopped   = illegalConfiscation for illegal choreographies (gate)
 *   pSuccess   = pAuth (1 - pStopped) pBase;  partial = partialBand * rest of what is authorised and not stopped
 *   quality    = D.quality (1 - lossStaff (1-staff)) (1 - lossPrep (1-readiness))
 *   strength   = quality * resultFactor(result)         IT term = D.itImpact * strength
 *
 * resolveOutcome() draws the result with pure deterministic lots (no RNG state),
 * previewStrength() is the expectation (UI and pre-seal IT).
 */
import { clubAuthorizes, materialCost, prepDays } from '@/sim/club/agreements';
import { commonChoreography } from '@/sim/curva/common';
import { clamp, lot } from '@/sim/football/math';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ChoreographyDef } from '@/data/schemas/matchday';
import type { MatchdayBalance } from '@/data/schemas/matchdayBalance';
import type { Match } from '@/sim/football/types';
import { addDays } from '@/core/date';
import { weatherSeverity } from '@/sim/weather/effects';
import { clubRelation, daysBetween, plannerGroup } from './planBase';
import type { ChoreographyCause, ChoreographyOutcome, ChoreographyResult, MatchdayPlan } from './types';

export function choreographyDef(data: GameData, id: string): ChoreographyDef | undefined {
  return data.content.choreographies.choreographies.find((c) => c.id === id);
}

/** Chance that the club authorizes a choreography. */
export function clubApproval(cfg: MatchdayBalance['choreography']['authorization'], relation: number): number {
  return clamp(cfg.clubBase + relation * cfg.clubPerRelation, cfg.min, 1);
}

export interface ChoreographyOdds {
  staff: number;
  readiness: number;
  materials: number;
  weather: number;
  /** Euro our group pays. */
  cost: number;
  /** Chance of success once authorised and not stopped. */
  pBase: number;
  pAuthorized: number;
  pStopped: number;
  pSuccess: number;
  pPartial: number;
  pFailed: number;
  quality: number;
  /** Expected strength (0-1). */
  expected: number;
  /** Failure chance hint thresholds (UI). */
  hint: 'low' | 'medium' | 'high';
}

/** What our group pays for it: the materials, less what the others put in when the whole curva does it. */
export function choreographyCost(
  world: World,
  data: GameData,
  matchId: string,
  def: ChoreographyDef,
  together = commonChoreography(world, data, matchId, plannerGroup(world)),
): number {
  return Math.round(materialCost(world, data, def.cost) * together.cost);
}

export function choreographyOdds(
  world: World,
  data: GameData,
  match: Match,
  plan: MatchdayPlan,
  def: ChoreographyDef,
  present: number,
): ChoreographyOdds {
  const c = data.balance.matchday.choreography;
  const group = plannerGroup(world);
  const staff = Math.min(1, present / def.people);
  const days = prepDays(world, data, def.prepDays);
  const readiness =
    days === 0 || plan.choreographySetOn === null
      ? 1
      : Math.min(1, Math.max(0, daysBetween(plan.choreographySetOn, match.date)) / days);
  const treasury = group?.treasury ?? 0;
  const together = commonChoreography(world, data, match.id, group);
  const cost = choreographyCost(world, data, match.id, def, together);
  const materials = cost > 0 ? Math.min(1, Math.max(0, treasury) / cost) : 1;
  const sev = weatherSeverity(world, data, match);
  const weather = def.weatherSensitivity.wind * sev.wind + def.weatherSensitivity.rain * sev.rain;
  const pBase = clamp(
    c.baseSuccess +
      c.staffWeight * (staff - 1) +
      c.prepWeight * (readiness - 1) +
      c.materialsWeight * (materials - 1) -
      c.weatherWeight * weather +
      together.success,
    0,
    c.maxSuccess,
  );
  const a = c.authorization;
  const relation = group ? clubRelation(world, group.id) : 0;
  const heat = group?.stats.heat ?? 0;
  const clubOk =
    (def.authorization === 'club' || def.authorization === 'both') && !clubAuthorizes(world)
      ? clubApproval(a, relation)
      : 1;
  const questuraOk =
    def.authorization === 'questura' || def.authorization === 'both'
      ? clamp(a.questuraBase - heat * a.questuraPerHeat, a.min, 1)
      : 1;
  const pAuthorized = clubOk * questuraOk;
  const pStopped = def.illegal ? c.illegalConfiscation : 0;
  const open = pAuthorized * (1 - pStopped);
  const pSuccess = open * pBase;
  const pPartial = open * (1 - pBase) * c.partialBand;
  const pFailed = Math.max(0, 1 - pSuccess - pPartial);
  const quality = def.quality * (1 - c.lossFromStaff * (1 - staff)) * (1 - c.lossFromPrep * (1 - readiness));
  const expected = quality * (pSuccess * c.resultFactor.success + pPartial * c.resultFactor.partial);
  const hint = pFailed >= c.hintHigh ? 'high' : pFailed >= c.hintMedium ? 'medium' : 'low';
  return { staff, readiness, materials, weather, cost, pBase, pAuthorized, pStopped, pSuccess, pPartial, pFailed, quality, expected, hint };
}

/** Main reason a failed choreography went wrong (the weakest factor). */
function failureCause(o: ChoreographyOdds): ChoreographyCause {
  const gaps: [ChoreographyCause, number][] = [
    ['staff', 1 - o.staff],
    ['preparation', 1 - o.readiness],
    ['materials', 1 - o.materials],
    ['weather', o.weather],
  ];
  gaps.sort((x, y) => y[1] - x[1]);
  const top = gaps[0] as [ChoreographyCause, number];
  return top[1] > 0.05 ? top[0] : 'ok';
}

/** Draws the result with deterministic lots keyed by match (no RNG state consumed). */
export function resolveOutcome(
  world: World,
  data: GameData,
  match: Match,
  plan: MatchdayPlan,
  def: ChoreographyDef,
  present: number,
): ChoreographyOutcome {
  const c = data.balance.matchday.choreography;
  const o = choreographyOdds(world, data, match, plan, def, present);
  const key = [world.seed, match.id, 'choreography'] as const;
  const group = plannerGroup(world);
  let result: ChoreographyResult;
  let cause: ChoreographyCause = 'ok';
  if (lot(...key, 'auth') >= o.pAuthorized) {
    result = 'failed';
    cause = 'denied';
  } else if (def.illegal && lot(...key, 'stop') < o.pStopped) {
    result = 'failed';
    cause = 'confiscated';
  } else {
    const u = lot(...key, 'result');
    if (u < o.pBase) result = 'success';
    else if (u < o.pBase + (1 - o.pBase) * c.partialBand) result = 'partial';
    else result = 'failed';
    if (result !== 'success') cause = failureCause(o);
  }
  const paid = cause === 'denied' ? 0 : Math.min(Math.max(0, group?.treasury ?? 0), o.cost);
  return { id: def.id, result, cause, strength: o.quality * c.resultFactor[result], paid };
}

/** IT choreography term (0-1) of the followed curva: sealed outcome, else the expectation. */
export function choreographyTerm(
  world: World,
  data: GameData,
  match: Match,
  plan: MatchdayPlan | undefined,
  present: number,
): number {
  if (!plan) return 0;
  if (plan.prematch) {
    const out = plan.prematch.choreography;
    const def = out ? choreographyDef(data, out.id) : undefined;
    return out && def ? clamp(def.itImpact * out.strength, 0, 1) : 0;
  }
  if (!plan.choreographyId) return 0;
  const def = choreographyDef(data, plan.choreographyId);
  if (!def) return 0;
  return clamp(def.itImpact * choreographyOdds(world, data, match, plan, def, present).expected, 0, 1);
}

/** Last day the choreography can still be chosen to be fully prepared (UI hint). */
export function readyBy(days: number, matchDate: string): string {
  return addDays(matchDate, -days);
}
