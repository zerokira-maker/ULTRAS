/**
 * Matchday flow around the match (sez. 16.1, 16.3):
 *
 *   sealPrematch()    at kick-off (every path that builds the engine setup: Gioca, Simula,
 *                     Continue): gate checks, choreography result, cost paid, plan locked.
 *                     Deterministic: pure lots keyed by (seed, match, ...), no RNG state.
 *   panelSetupFor()   what the live curva panel starts from.
 *   storeLiveSummary()  the panel summary goes into the plan when the match is recorded.
 *   settleMatchday()  after the match (football:matchPlayed): consequences of banners,
 *                     choreography, protest, pyro, incidents on the club relation, the group,
 *                     the members' morale, chant knowledge, club sanctions, messages and news.
 *                     Gates (raduno, corteo, ingresso, deflusso) are events of the event
 *                     engine (src/data/events/matchday.json) that leave flags read here:
 *                       mday.gathering.late   the gathering ran late: arrival counts as late
 *                       mday.gate.heated      tension at the gate: banners are stopped more, heat
 *                     and flags set here for the evening events: mday.played, mday.tension.
 * M5: carried material (carried.ts): gate check at sealPrematch, used units removed at the settlement.
 * Clashes are opened by trips and events (sim/clashes/open.ts openClash), not here.
 */
import { moveCash } from '@/sim/economy/ledger';
import { pushMessage } from '@/core/inbox';
import { addDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, lot } from '@/sim/football/math';
import { clubState, findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { pushNews } from '@/sim/media/news';
import { baseSupportTerms } from './index';
import { topicEffects, confiscationChance } from './banners';
import { learnChant } from './chants';
import { checkCarried, panelItems } from './carried';
import { removeItems } from '@/sim/group/inventory';
import { choreographyDef, resolveOutcome } from './choreography';
import {
  addClubRelation,
  clubRelation,
  followedSideOf,
  isFollowedClub,
  planOf,
  plannerGroup,
} from './planBase';
import type { LivePanelSummary, MatchdayPlan, PanelSetup, PrematchOutcome } from './types';
import type { LiveMatchState } from '@/sim/football/liveTypes';

const NEWS_NS = ['news', 'matchday'].join('.');

const flag = (world: World, key: string): boolean => (world.flags[key] ?? 0) > 0;

/** Locks the plan and resolves what happens before the first minute. Idempotent. */
export function sealPrematch(world: World, data: GameData, match: Match): PrematchOutcome | null {
  // `?.`: old saves replay matches in migrations before the v6 field exists.
  if (!world.matchdayPlans || !isFollowedClub(world, match)) return null;
  const plan = planOf(world, match.id);
  if (plan.prematch) return plan.prematch;
  const cfg = data.balance.matchday;
  const group = plannerGroup(world);
  const heat = group?.stats.heat ?? 0;
  const relation = group ? clubRelation(world, group.id) : 0;
  const arrival = flag(world, 'mday.gathering.late') ? 'late' : plan.arrival;
  const arrivalFactor = cfg.gate.arrival[arrival];
  const heated = flag(world, 'mday.gate.heated');
  const key = [world.seed, match.id, 'prematch'] as const;

  const banners = plan.banners.map((b) => {
    if (b.kind === 'group' || b.topic === null) return { entryId: b.id, shown: true };
    const p = confiscationChance(data, b.topic, heat, relation, arrivalFactor, heated);
    return { entryId: b.id, shown: lot(...key, 'banner', b.id) >= p };
  });

  const def = plan.choreographyId && group ? choreographyDef(data, plan.choreographyId) : undefined;
  let choreography = null;
  if (def && group) {
    const present = baseSupportTerms(world, data, match, followedSideOf(world, match)).present;
    choreography = resolveOutcome(world, data, match, plan, def, present);
    moveCash(world, data, group, 'choreography', -choreography.paid);
  }
  const delayed = lot(...key, 'delay') < cfg.gate.delayChance * arrivalFactor;
  const carried = checkCarried(world, data, plan, group, { relation, arrivalFactor, heated });
  plan.prematch = { choreography, banners, delayed, setlist: [...plan.chantSetlist], carried };
  return plan.prematch;
}

/** Initial state of the live curva panel of the followed side (null: no plan group, nothing to command). */
export function panelSetupFor(world: World, data: GameData, match: Match): PanelSetup | null {
  const plan = world.matchdayPlans?.[match.id];
  if (!plan?.prematch || !isFollowedClub(world, match)) return null;
  const need = data.balance.matchday.plan.assignmentNeeded;
  const mean = (ids: string[], pick: (id: string) => number): number => {
    let sum = 0;
    let n = 0;
    for (const id of ids) {
      if (!world.members[id]) continue;
      sum += pick(id);
      n += 1;
    }
    return n === 0 ? 0 : sum / n;
  };
  const wavers = plan.assignments.flagWavers;
  const flagSkill =
    Math.min(1, wavers.length / need.flagWavers) * (mean(wavers, (id) => world.members[id]?.attributes.flagWaving ?? 1) / 20);
  const stewards = plan.assignments.stewards;
  const out = plan.prematch.choreography;
  return {
    side: followedSideOf(world, match),
    setlist: [...plan.prematch.setlist],
    choreographyStrength: out ? out.strength : 0,
    choreographyId: out ? out.id : null,
    protest: plan.protest,
    flagSkill: clamp(flagSkill, 0, 1),
    stewardCover: clamp(stewards.length / need.stewards, 0, 1),
    delayed: plan.prematch.delayed,
    items: panelItems(data, plannerGroup(world), plan.prematch.carried ?? []),
  };
}

/** Writes the panel summary of a finished live match into its plan. */
export function storeLiveSummary(world: World, s: LiveMatchState): void {
  if (!s.panel || !world.matchdayPlans) return;
  planOf(world, s.matchId).live = structuredClone(s.panel.summary);
}

/** Applies the consequences of the followed club's match once (plan.settled). */
export function settleMatchday(ctx: SimContext, matchId: string): void {
  const { world, data } = ctx;
  const loc = findMatch(world, matchId);
  const plan: MatchdayPlan | undefined = world.matchdayPlans[matchId];
  if (!loc || !plan || plan.settled || !isFollowedClub(world, loc.match) || loc.match.result === null) return;
  plan.settled = true;
  const cfg = data.balance.matchday;
  const group = plannerGroup(world);
  const result = loc.match.result;
  const club = clubState(world, world.followedClubId);
  const own = loc.match.home === world.followedClubId ? result.home : result.away;
  const rival = loc.match.home === world.followedClubId ? result.away : result.home;
  const outcome =
    own !== rival ? (own > rival ? 'win' : 'loss') : result.winnerId === null ? 'draw' : result.winnerId === world.followedClubId ? 'win' : 'loss';
  world.flags['mday.played'] = 1;
  const live: LivePanelSummary | null = plan.live;
  world.flags['mday.tension'] = (live?.peakTension ?? 0) >= cfg.post.outflowTension ? 1 : 0;
  const heatedGate = flag(world, 'mday.gate.heated');
  delete world.flags['mday.gathering.late'];
  delete world.flags['mday.gate.heated'];
  if (!group) return;

  let dRelation = 0;
  let dRespect = 0;
  let dReputation = 0;
  let dImage = 0;
  let heat = heatedGate ? cfg.gate.heatedGateHeat : 0;
  let moraleDelta = cfg.post.morale[outcome];
  const risks: number[] = [];
  const pre = plan.prematch;

  // Choreography.
  const choreo = pre?.choreography ?? null;
  const choreoDef = choreo ? choreographyDef(data, choreo.id) : undefined;
  if (choreo && choreoDef) {
    const factor = cfg.choreography.resultFactor[choreo.result];
    dReputation += choreoDef.reputationImpact * factor;
    moraleDelta += choreo.result === 'failed' ? cfg.choreography.moraleFailed : cfg.choreography.moraleSuccess * factor;
    if (choreoDef.illegal && choreo.cause !== 'confiscated' && choreo.cause !== 'denied') {
      risks.push(cfg.choreography.illegalSanctionRisk);
      heat += cfg.choreography.illegalHeat;
    }
    const msg = `inbox.matchday.choreography.${choreo.result}`;
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${msg}.title`,
      bodyKey: `${msg}.body`,
      params: { club: clubName(data, world.followedClubId), choreography: `$t(choreography.${choreo.id}.name)` },
    });
    if (choreo.result === 'success')
      pushNews(ctx, {
        key: `${NEWS_NS}.choreography.success`,
        params: { club: clubName(data, world.followedClubId), choreography: `$t(choreography.${choreo.id}.name)` },
      });
  }

  // Banners shown (plan) and improvised ones.
  const intensity = group.ideology.intensity / 100;
  const addBanner = (topic: Parameters<typeof topicEffects>[1]): void => {
    const fx = topicEffects(data, topic);
    dRelation += fx.clubRelation;
    dRespect += fx.respect;
    dReputation += fx.reputation;
    dImage += fx.publicImage;
    heat += fx.heat;
    if (fx.sanctionRisk > 0) risks.push(fx.sanctionRisk);
    if (topic === 'political') risks.push(cfg.banners.politicalIntensityRisk * intensity);
  };
  for (const b of plan.banners) {
    if (b.kind !== 'message' || b.topic === null) continue;
    if (pre?.banners.find((x) => x.entryId === b.id)?.shown) addBanner(b.topic);
  }
  for (const b of live?.banners ?? []) if (b.shown) addBanner(b.topic);

  // Protest: planned (type effects) and live (protest points).
  if (plan.protest) {
    const fx = cfg.protests[plan.protest];
    dRelation += fx.clubRelation;
    dRespect += fx.respect;
    dReputation += fx.reputation;
    dImage += fx.publicImage;
    heat += fx.heat;
    if (fx.sanctionRisk > 0) risks.push(fx.sanctionRisk);
  }
  if (live && live.protestPoints > 0) {
    const pp = cfg.panel.protestPoint;
    dRelation += pp.clubRelation * live.protestPoints;
    dRespect += pp.respect * live.protestPoints;
    dReputation += pp.reputation * live.protestPoints;
  }
  if (live) {
    heat += live.heat;
    risks.push(...live.sanctionRisks);
  }

  // Carried material: confiscated at the gate (already out of the stock), used in the stand.
  for (const c of pre?.carried ?? []) if (c.confiscated) heat += data.balance.items.gate.heatPerConfiscated * c.quantity;
  for (const [id, n] of Object.entries(live?.itemsUsed ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) removeItems(group, id, n);

  // Chant knowledge: the setlist is rehearsed, the chants sung live are learned.
  for (const id of pre?.setlist ?? []) learnChant(world, data, id, cfg.chants.learnPerMatch);
  for (const id of live?.chantsUsed ?? []) learnChant(world, data, id, cfg.chants.learnPerUse);

  // Club sanctions (independent risks), drawn with a pure lot.
  const p = 1 - risks.reduce((acc, r) => acc * (1 - clamp(r, 0, 1)), 1);
  if (risks.length > 0 && lot(world.seed, matchId, 'sanction') < p) {
    const closure = p >= cfg.sanctions.closureRisk && lot(world.seed, matchId, 'sanction-kind') < cfg.sanctions.closureChance;
    const amount = closure ? 0 : Math.round((cfg.sanctions.fineBase + cfg.sanctions.fineStep * p) / cfg.sanctions.fineRounding) * cfg.sanctions.fineRounding;
    const kind = closure ? 'closure' : 'fine';
    club.sanctions.push({
      id: `sanction-${matchId}`,
      date: world.date,
      kind: closure ? 'sectorClosure' : 'fine',
      amount,
      matches: closure ? cfg.sanctions.closureMatches : 0,
    });
    dRelation += cfg.sanctions.relationPenalty;
    dImage += cfg.sanctions.publicImagePenalty;
    moraleDelta += cfg.post.morale.sanction;
    const params = { club: clubName(data, world.followedClubId), amount, matches: cfg.sanctions.closureMatches };
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `inbox.matchday.sanction.${kind}.title`,
      bodyKey: `inbox.matchday.sanction.${kind}.body`,
      params,
      important: true,
    });
    pushNews(ctx, { key: `${NEWS_NS}.sanction.${kind}`, params });
    world.flags['mday.sanctioned'] = 1;
  }

  // Apply to the group, the club relation and the members.
  addClubRelation(world, group.id, dRelation);
  group.stats.respect = clamp(group.stats.respect + dRespect, 0, 100);
  group.stats.reputation = clamp(group.stats.reputation + dReputation, 0, 100);
  group.stats.publicImage = clamp(group.stats.publicImage + dImage, 0, 100);
  group.stats.heat = clamp(group.stats.heat + heat - (heat <= 0 ? cfg.post.heatDecayOnClean : 0), 0, 100);
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (m) m.status.morale = clamp(m.status.morale + moraleDelta, 0, 100);
  }

  // Club and questura reactions.
  if (Math.abs(dRelation) >= cfg.post.reactionThreshold) {
    const k = dRelation > 0 ? 'pleased' : 'angry';
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `inbox.matchday.clubReaction.${k}.title`,
      bodyKey: `inbox.matchday.clubReaction.${k}.body`,
      params: { club: clubName(data, world.followedClubId) },
    });
  }
  if (group.stats.heat >= cfg.post.questuraHeat && heat > 0) {
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.matchday.questura.title',
      bodyKey: 'inbox.matchday.questura.body',
      params: { club: clubName(data, world.followedClubId) },
      important: true,
    });
  }
}

function clubName(data: GameData, clubId: string): string {
  return data.world.clubs.clubs.find((c) => c.id === clubId)?.name ?? clubId;
}

/** Daily upkeep: drops old plans and the one-day flags of the previous matchday. */
export function matchdayUpkeep(ctx: SimContext, keepDays: number): void {
  const { world } = ctx;
  delete world.flags['mday.played'];
  delete world.flags['mday.tension'];
  delete world.flags['mday.sanctioned'];
  const cutoff = addDays(world.date, -keepDays);
  for (const [id, plan] of Object.entries(world.matchdayPlans)) {
    const loc = findMatch(world, id);
    if (!loc) {
      delete world.matchdayPlans[id];
      continue;
    }
    if (plan.settled && loc.match.date < cutoff) delete world.matchdayPlans[id];
  }
}
