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
 * M7: a closed sector (sim/club/sector.ts) skips all this, a closure sanction opens one (closure.ts);
 * protests feed the campaign of the group (campaign.ts), agreements soften gates and choreographies.
 * M5: carried material (carried.ts): gate check at sealPrematch, used units removed at the settlement.
 * Clashes are opened by trips and events (sim/clashes/open.ts openClash), not here.
 */
import { moveCash } from '@/sim/economy/ledger';
import { pushMessage } from '@/core/inbox';
import { addDays, diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { breachAgreements, gateFactor, materialCost, relationLoss } from '@/sim/club/agreements';
import { protestFatigue, recordProtest } from '@/sim/club/campaign';
import { openClosure, settleClosedMatch } from '@/sim/club/closure';
import { curvaOutOf } from '@/sim/club/sector';
import { guestsOut, rulesFor } from '@/sim/politics/measures';
import { clubGroup } from '@/sim/club/who';
import { commonFor, commonProtestLevel, partnersOf } from '@/sim/curva/common';
import { payShared } from '@/sim/curva/spending';
import { clamp, lot } from '@/sim/football/math';
import { clubState, findMatch } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { pushNews } from '@/sim/media/news';
import { getRivalry } from '@/sim/rivals/relations';
import { weatherFlags } from '@/sim/weather/effects';
import { baseSupportTerms } from './index';
import { topicEffects, confiscationChance } from './banners';
import { learnChant } from './chants';
import { atStadium, settleDeeds } from './deeds';
import { equipmentAt } from './brought';
import { OTHERS_ORDERS } from './panel';
import { panelRight } from '@/sim/career/powers';
import { checkCarried, panelItems } from './carried';
import { removeItems } from '@/sim/group/inventory';
import { choreographyDef, choreographyOdds, resolveOutcome } from './choreography';
import {
  addClubRelation,
  clubRelation,
  followedSideOf,
  isFollowedClub,
  planOf,
  plannerGroup,
} from './planBase';
import type { ChoreographyOutcome, LivePanelSummary, MatchdayPlan, PanelSetup, PrematchOutcome } from './types';
import type { LiveMatchState } from '@/sim/football/liveTypes';

const NEWS_NS = ['news', 'matchday'].join('.');

const flag = (world: World, key: string): boolean => (world.flags[key] ?? 0) > 0;

/** Locks the plan and resolves what happens before the first minute. Idempotent. */
export function sealPrematch(world: World, data: GameData, match: Match): PrematchOutcome | null {
  if (!isFollowedClub(world, match)) return null;
  const plan = planOf(world, match.id);
  if (plan.prematch) return plan.prematch;
  const out = curvaOutOf(world, match);
  if (out) {
    // Nobody in the sector: nothing is shown, paid or stopped (sim/club/closure.ts settles the rest).
    const banners = plan.banners.map((b) => ({ entryId: b.id, shown: false }));
    plan.prematch = { choreography: null, banners, delayed: false, setlist: [], carried: [], closed: out };
    return plan.prematch;
  }
  if (match.away === world.followedClubId && guestsOut(world, data, match)) {
    // Nobody of ours has left: nothing is shown, paid or stopped.
    const banners = plan.banners.map((b) => ({ entryId: b.id, shown: false }));
    plan.prematch = { choreography: null, banners, delayed: false, setlist: [], carried: [], banned: true };
    return plan.prematch;
  }
  const cfg = data.balance.matchday;
  const group = plannerGroup(world);
  const heat = group?.stats.heat ?? 0;
  const relation = group ? clubRelation(world, group.id) : 0;
  const arrival = flag(world, 'mday.gathering.late') ? 'late' : plan.arrival;
  const arrivalFactor = cfg.gate.arrival[arrival];
  const heated = flag(world, 'mday.gate.heated');
  const gate = gateFactor(world, data) * rulesFor(world, data, match).gate;
  const key = [world.seed, match.id, 'prematch'] as const;

  const banners = plan.banners.map((b) => {
    if (b.kind === 'group' || b.topic === null) return { entryId: b.id, shown: true };
    const p = confiscationChance(data, b.topic, heat, relation, arrivalFactor, heated) * gate;
    return { entryId: b.id, shown: lot(...key, 'banner', b.id) >= p };
  });

  const def = plan.choreographyId && group ? choreographyDef(data, plan.choreographyId) : undefined;
  let choreography: ChoreographyOutcome | null = null;
  if (def && group) {
    const present = baseSupportTerms(world, data, match, followedSideOf(world, match)).present;
    choreography = resolveOutcome(world, data, match, plan, def, present);
    moveCash(world, data, group, 'choreography', -choreography.paid);
    if (choreography.cause !== 'denied') {
      const { cost } = choreographyOdds(world, data, match, plan, def, present);
      const partnersPaid = payShared(world, data, match.id, group, materialCost(world, data, def.cost) - cost);
      if (partnersPaid > 0) choreography.partnersPaid = partnersPaid;
    }
  }
  const delayed = lot(...key, 'delay') < cfg.gate.delayChance * arrivalFactor * gate;
  const carried = checkCarried(world, data, plan, group, { relation, arrivalFactor, heated, measures: rulesFor(world, data, match).gate });
  plan.prematch = { choreography, banners, delayed, setlist: [...plan.chantSetlist], carried };
  return plan.prematch;
}

/** Initial state of the live curva panel of the followed side (null: no plan group, nothing to command). */
export function panelSetupFor(world: World, data: GameData, match: Match): PanelSetup | null {
  const plan = world.matchdayPlans?.[match.id];
  if (!plan?.prematch || plan.prematch.closed || plan.prematch.banned || !isFollowedClub(world, match)) return null;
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
  const group = plannerGroup(world);
  const flags = group ? equipmentAt(world, data, group, match.id).flag : 0;
  // A flag waver without a flag does not wave.
  const flagSkill =
    Math.min(1, Math.min(wavers.length, flags) / need.flagWavers) * (mean(wavers, (id) => world.members[id]?.attributes.flagWaving ?? 1) / 20);
  const stewards = plan.assignments.stewards;
  const out = plan.prematch.choreography;
  // Who leads from home leaves the orders to who is there.
  const there = atStadium(world, data);
  return {
    side: followedSideOf(world, match),
    setlist: [...plan.prematch.setlist],
    choreographyStrength: out ? out.strength : 0,
    choreographyId: out ? out.id : null,
    protest: plan.protest,
    protestLevel: commonProtestLevel(world, data, match.id),
    flagSkill: clamp(flagSkill * weatherFlags(world, data, match), 0, 1),
    flags,
    stewardCover: clamp(stewards.length / need.stewards, 0, 1),
    delayed: plan.prematch.delayed,
    items: panelItems(data, group, plan.prematch.carried ?? []),
    pyroFactor: rulesFor(world, data, match).pyro,
    ...(guestsOut(world, data, match) && { alone: true }),
    rivalry: getRivalry(world, data, match.home, match.away).type,
    ...(group && { byOthers: OTHERS_ORDERS.filter((a) => !there || panelRight(world, data, a) !== 'direct') }),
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
  if (plan.prematch?.closed) {
    settleClosedMatch(ctx, loc.match, plan.prematch.closed, cfg.post.morale[outcome]);
    return;
  }
  if (plan.prematch?.banned) {
    if (group) group.stats.heat = clamp(group.stats.heat - cfg.post.heatDecayOnClean, 0, 100);
    for (const id of group?.memberIds ?? []) {
      const m = world.members[id];
      if (m) m.status.morale = clamp(m.status.morale + cfg.post.morale[outcome], 0, 100);
    }
    return;
  }
  if (!group) {
    // The protagonist is in no group: the one that leads the curva may be contesting the club.
    const leading = clubGroup(world);
    if (leading) recordProtest(ctx, leading, matchId, { planned: plan.protest, banners: 0, points: 0 });
    return;
  }

  let dRelation = 0;
  let dRespect = 0;
  let dReputation = 0;
  let dImage = 0;
  let dCohesion = 0;
  // Who has agreements with the club has more to lose.
  const loss = relationLoss(world, data, group.id);
  let against = 0;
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
      const { pyro } = rulesFor(world, data, loc.match);
      risks.push(cfg.choreography.illegalSanctionRisk * pyro);
      heat += cfg.choreography.illegalHeat * pyro;
    }
    const msg = `inbox.matchday.choreography.${choreo.result}`;
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${msg}.title`,
      bodyKey: `${msg}.body`,
      params: { club: clubName(data, world.followedClubId), choreography: `$t(choreography.${choreo.id}.name)` },
    });
    if (choreo.partnersPaid)
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.matchday.sharedCost.title',
        bodyKey: 'inbox.matchday.sharedCost.body',
        params: {
          choreography: `$t(choreography.${choreo.id}.name)`,
          own: Math.round(choreo.paid),
          partners: Math.round(choreo.partnersPaid),
        },
      });
    const shared = commonFor(world, matchId, 'choreography');
    if (choreo.result === 'success' && shared?.joined.includes(group.id)) {
      const { reputation } = data.balance.curva.common.choreography;
      dReputation += reputation;
      for (const g of partnersOf(world, shared, group.id)) g.stats.reputation = clamp(g.stats.reputation + reputation, 0, 100);
    }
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
    if (topic === 'club') against += 1;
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
    // The whole curva protests: the club takes it worse, from everybody (sim/curva/common.ts).
    const partners = partnersOf(world, commonFor(world, matchId, 'protest'), group.id);
    const together = partners.length > 0 ? data.balance.curva.common.protest : { clubRelation: 1, reputation: 1 };
    for (const g of partners) addClubRelation(world, g.id, fx.clubRelation);
    // One protest after another: it impresses nobody any more.
    const tired = protestFatigue(ctx);
    dRelation += fx.clubRelation * together.clubRelation * loss;
    dRespect += fx.respect * tired.factor;
    dReputation += fx.reputation * together.reputation * tired.factor;
    dCohesion += tired.cohesion;
    dImage += fx.publicImage;
    heat += fx.heat;
    if (fx.sanctionRisk > 0) risks.push(fx.sanctionRisk);
  }
  if (live && live.protestPoints > 0) {
    const pp = cfg.panel.protestPoint;
    dRelation += pp.clubRelation * live.protestPoints * loss;
    dRespect += pp.respect * live.protestPoints;
    dReputation += pp.reputation * live.protestPoints;
  }
  recordProtest(ctx, group, matchId, { planned: plan.protest, banners: against, points: live?.protestPoints ?? 0 });
  if (plan.protest) breachAgreements(ctx, group.id, 'protest', matchId);
  if (live) {
    heat += live.heat;
    risks.push(...live.sanctionRisks);
    const own = settleDeeds(world, data, group, live);
    dImage += own.image;
    moraleDelta += own.morale;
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
    const serious = p >= cfg.sanctions.closureRisk && lot(world.seed, matchId, 'sanction-kind') < cfg.sanctions.closureChance;
    const repeat = !serious && repeatOffence(world, data, matchId);
    const closure = serious || repeat;
    const amount = closure ? 0 : Math.round((cfg.sanctions.fineBase + cfg.sanctions.fineStep * p) / cfg.sanctions.fineRounding) * cfg.sanctions.fineRounding;
    const id = `sanction-${matchId}`;
    club.sanctions.push({
      id,
      date: world.date,
      kind: closure ? 'sectorClosure' : 'fine',
      amount,
      matches: closure ? cfg.sanctions.closureMatches : 0,
    });
    dRelation += cfg.sanctions.relationPenalty * loss;
    dImage += cfg.sanctions.publicImagePenalty;
    moraleDelta += cfg.post.morale.sanction;
    if (closure) openClosure(ctx, id, cfg.sanctions.closureMatches, repeat);
    else {
      const params = { club: clubName(data, world.followedClubId), amount };
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.matchday.sanction.fine.title',
        bodyKey: 'inbox.matchday.sanction.fine.body',
        params,
        important: true,
      });
      pushNews(ctx, { key: `${NEWS_NS}.sanction.fine`, params });
    }
    breachAgreements(ctx, group.id, closure ? 'closure' : 'fine', matchId);
    world.flags['mday.sanctioned'] = 1;
  }

  // Apply to the group, the club relation and the members.
  addClubRelation(world, group.id, dRelation);
  group.stats.respect = clamp(group.stats.respect + dRespect, 0, 100);
  group.stats.reputation = clamp(group.stats.reputation + dReputation, 0, 100);
  group.stats.publicImage = clamp(group.stats.publicImage + dImage, 0, 100);
  if (dCohesion !== 0) group.stats.cohesion = clamp(group.stats.cohesion + dCohesion, 0, 100);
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

/** Too many fines since the last closure: the next sanction may be one (matchday.json sanctions.repeat). */
function repeatOffence(world: World, data: GameData, matchId: string): boolean {
  const { days, fines, chance } = data.balance.matchday.sanctions.repeat;
  const { sanctions } = clubState(world, world.followedClubId);
  const since = sanctions.findLast((s) => s.kind === 'sectorClosure')?.date ?? '';
  const recent = sanctions.filter((s) => s.kind === 'fine' && s.date > since && diffDays(s.date, world.date) <= days);
  return recent.length >= fines && lot(world.seed, matchId, lotKey('club', 'closureKind')) < chance;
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
