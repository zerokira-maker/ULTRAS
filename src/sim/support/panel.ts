/**
 * Curva panel (sez. 16.2): what the protagonist's curva does during the match and what
 * happens in the stand. State: LiveMatchState.panel (PanelState, plain JSON).
 *
 * Determinism: the panel has its own RNG stream (match seed + salt). It is drawn once
 * a minute (PANEL_DRAWS floats whatever happens) plus by the few actions that need a
 * die (pyro, improvised banner), so the match stream never shifts when the protagonist
 * intervenes: intervening changes the barometer, not the random sequence of the match.
 * Without any intervention the panel still runs (incidents), identically in Simula and Gioca.
 *
 * Actions (action config in balance matchday.panel.actions, incidents in panel.incidents):
 *   chant         setlist chant or any chant of the library: barometer boost = maxLevelBoost * itEffect * skill
 *   choreography  unveils the planned choreography once (boost = launchBoost * strength)
 *   flags         flag display, skill from the assigned flag wavers
 *   clap          cheap, small boost
 *   silence       protest silence: the barometer drops, energy comes back, protest points
 *   protest       contestation towards the club: protest points, small drop, tension
 *   answer        answers a rival chant (only while it is being sung)
 *   pyro          needs a carried pyro item (M5, carried.ts): consumes one unit; boost = delta * item.impact,
 *                 heat = item.heatOnUse; tension, sanction risk, may be stopped by the stewards
 *   banner        improvised message banner (same filter as the plan)
 * Tension: starts from a floor given by the relation with the other fanbase (balance panel.rivalry) and goes back
 * to it; incidents, actions and what happens on the pitch (panel.facts) move it. A hostile match has more incidents.
 * How much an action gives also depends on the moment, on what was done just before and on the breath left (stand.ts).
 * Every action costs energy (nudgeCurva), has a cooldown in match minutes and leaves a
 * `curvaAction` event; incidents leave `curvaIncident` events.
 *
 * The choreography and the answers do not wait for him when he does not direct them, or is not there (othersOrder).
 * Who may order them, who can only propose them (`chance`: a die of the panel stream, a no costs only a
 * pause) and what the protagonist does himself (deeds.ts): sim/career/powers.ts.
 */
import { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { MatchdayBalance, PanelIncident, ProtestEffects } from '@/data/schemas/matchdayBalance';
import { PANEL_INCIDENTS } from '@/data/schemas/matchdayBalance';
import { clamp } from '@/sim/football/math';
import type { LiveEvent, LiveMatchState } from '@/sim/football/liveTypes';
import type { NewEvent } from '@/sim/football/liveEngine';
import { nudgeCurva } from './barometer';
import { checkBannerText } from './banners';
import { chantDef, chantSkill } from './chants';
import { plannerGroup } from './planBase';
import { nextPyroItem } from './carried';
import { judge, kindOf, paceCost, remember, standMinute, tell } from './stand';
import type { BannerTopic, LivePanelSummary, PanelAction, PanelSetup, PanelState, StandReason } from './types';

/** Floats drawn by every panel minute. */
const PANEL_DRAWS = 6;

export type PanelEmit = (e: NewEvent) => void;

export function emptySummary(): LivePanelSummary {
  return {
    actions: {},
    incidents: {},
    chantsUsed: [],
    banners: [],
    protestPoints: 0,
    pyroUsed: 0,
    itemsUsed: {},
    sanctionRisks: [],
    heat: 0,
    peakTension: 0,
  };
}

const rivalryOf = (cfg: MatchdayBalance, setup: PanelSetup) => cfg.panel.rivalry[setup.rivalry ?? 'neutral'];

/** Where the tension starts and goes back to. */
export const tensionFloor = (cfg: MatchdayBalance, setup: PanelSetup): number =>
  rivalryOf(cfg, setup).floor * (setup.alone ? cfg.panel.aloneFloor : 1);

function factOf(e: LiveEvent, side: PanelState['side']): keyof MatchdayBalance['panel']['facts'] | null {
  const own = e.side === side;
  if (e.kind === 'goal') return own ? 'scored' : 'conceded';
  if (e.kind === 'penaltyAwarded') return own ? 'penaltyFor' : 'penaltyAgainst';
  if (e.kind === 'card') return e.color === 'yellow' ? (own ? 'ownYellow' : 'rivalYellow') : own ? 'ownRed' : 'rivalRed';
  return null;
}

/** Goals, cards and penalties since the last minute. */
function feelMatch(cfg: MatchdayBalance, s: LiveMatchState, p: PanelState): void {
  const felt = p.felt ?? s.seq;
  let points = 0;
  for (let i = s.events.length - 1; i >= 0; i--) {
    const e = s.events[i] as LiveEvent;
    if (e.seq <= felt) break;
    const fact = factOf(e, p.side);
    if (fact) points += cfg.panel.facts[fact];
  }
  p.felt = s.seq;
  addTension(p, points * rivalryOf(cfg, p.setup).facts);
}

export function initPanel(cfg: MatchdayBalance, seed: number, setup: PanelSetup): PanelState {
  const panel: PanelState = {
    rng: Rng.fromSeed((seed ^ 0x9e3779b1) >>> 0).getState(),
    side: setup.side,
    setup,
    setlistIndex: 0,
    cooldowns: {},
    tension: tensionFloor(cfg, setup),
    felt: 0,
    choreographyLaunched: false,
    rivalChantUntil: null,
    answered: false,
    protest: setup.protest ? { type: setup.protest, until: cfg.protests[setup.protest].minutes } : null,
    summary: { ...emptySummary(), peakTension: tensionFloor(cfg, setup) },
  };
  return panel;
}

export const PLAYING: ReadonlySet<string> = new Set(['H1', 'H2', 'ET1', 'ET2']);

const addRisk = (p: PanelState, risk: number): void => {
  if (risk > 0) p.summary.sanctionRisks.push(risk);
};

function addTension(p: PanelState, points: number): void {
  p.tension = clamp(p.tension + points, 0, 100);
  p.summary.peakTension = Math.max(p.summary.peakTension, p.tension);
}

function bump(p: PanelState, key: PanelIncident, cfgHeat: number, tension: number, risk: number): void {
  addTension(p, tension);
  p.summary.heat += cfgHeat;
  addRisk(p, risk);
  p.summary.incidents[key] = (p.summary.incidents[key] ?? 0) + 1;
}

/** The orders a match cannot go without: the others give them when they are not up to the protagonist. */
export const OTHERS_ORDERS = ['choreography', 'answer'] as const satisfies readonly PanelAction[];

/** What the planned choreography, or an answer to the rival chant, gives to the barometer. */
const choreographyDelta = (cfg: MatchdayBalance, strength: number): number =>
  strength <= 0
    ? cfg.choreography.failedLaunchDelta
    : cfg.panel.actions.choreography.delta * cfg.choreography.launchBoost * strength;
const answerDelta = (cfg: MatchdayBalance): number => cfg.panel.actions.answer.delta + cfg.panel.answerBonus;

/** Pause, tension, attention and the line in the chronicle of an action that has been done. */
function register(
  cfg: MatchdayBalance,
  s: LiveMatchState,
  p: PanelState,
  { action, chantId, outcome, heat }: { action: PanelAction; chantId: string | null; outcome: 'ok' | 'failed'; heat: number },
  emit: PanelEmit,
): void {
  const a = cfg.panel.actions[action];
  p.cooldowns[action] = s.minutesPlayed + a.cooldown;
  addTension(p, a.tension);
  p.summary.heat += heat;
  p.summary.actions[action] = (p.summary.actions[action] ?? 0) + 1;
  emit({ kind: 'curvaAction', side: p.side, action, chantId, outcome, weight: 2 });
}

/** No dice: the same minute whether the match is watched or simulated. He can still propose it before them. */
function othersOrder(cfg: MatchdayBalance, s: LiveMatchState, p: PanelState, emit: PanelEmit): void {
  const { choreographyMinute, answerAfter } = cfg.panel.byOthers;
  for (const action of OTHERS_ORDERS) {
    if (!p.setup.byOthers?.includes(action)) continue;
    const show = action === 'choreography';
    const since = show ? choreographyMinute : (p.rivalChantUntil ?? Infinity) - cfg.panel.rivalChantMinutes + answerAfter;
    // A pause left by a "no" to him does not hold the others.
    if (s.minutesPlayed < since || actionBlock(cfg, { ...s, panel: { ...p, cooldowns: {} } }, action)) continue;
    const { strength, delta } = show
      ? { strength: p.setup.choreographyStrength, delta: choreographyDelta(cfg, p.setup.choreographyStrength) }
      : { strength: 1, delta: answerDelta(cfg) };
    const { energy, heat } = cfg.panel.actions[action];
    const { stand } = cfg.panel;
    const factor = delta > 0 ? judge(stand, s, p, action, action).factor : 1;
    if (!nudgeCurva(s[p.side].curva, delta * factor, energy)) continue;
    if (delta > 0) remember(stand, s, p, action, action);
    if (show) p.choreographyLaunched = true;
    else p.answered = true;
    register(cfg, s, p, { action, chantId: null, outcome: strength > 0 ? 'ok' : 'failed', heat }, emit);
  }
}

/** One minute of life in the stand. Called by the match engine after the barometer minute. */
export function panelMinute(cfg: MatchdayBalance, s: LiveMatchState, emit: PanelEmit): void {
  const p = s.panel;
  if (!p) return;
  const c = cfg.panel;
  const rng = Rng.fromState(p.rng);
  const u: number[] = [];
  for (let i = 0; i < PANEL_DRAWS; i++) u.push(rng.float());
  p.rng = rng.getState();

  const own = s[p.side].curva;
  const now = s.minutesPlayed;
  standMinute(c.stand, s, p);
  const goalDiff = p.side === 'home' ? s.score[0] - s.score[1] : s.score[1] - s.score[0];
  // Back to the floor, also from below: who calms a derby does it for a while.
  const floor = tensionFloor(cfg, p.setup);
  p.tension = p.tension > floor ? Math.max(floor, p.tension - c.tensionDecay) : Math.min(floor, p.tension + c.tensionDecay);
  feelMatch(cfg, s, p);

  // Planned or live protest: the barometer is held down while it lasts.
  if (p.protest) {
    const fx: ProtestEffects = cfg.protests[p.protest.type];
    const depth = p.protest.type === p.setup.protest ? (p.setup.protestLevel ?? 1) : 1;
    own.level = clamp(own.level + fx.levelPerMinute * depth, 0, 100);
    if (now >= p.protest.until) p.protest = null;
  }
  othersOrder(cfg, s, p, emit);
  // A rival chant nobody answers costs the barometer; after it ends the state resets.
  if (p.rivalChantUntil !== null) {
    if (now > p.rivalChantUntil) {
      p.rivalChantUntil = null;
      p.answered = false;
    } else if (!p.answered) own.level = clamp(own.level - c.rivalChantPenalty, 0, 100);
  }

  // The floor is already in the rate of the rivalry.
  const tensionMult = 1 + Math.max(0, p.tension - floor) / c.tensionScale;
  const { rate } = rivalryOf(cfg, p.setup);
  const losing = goalDiff < 0 ? c.losingFactor : 1;
  const lowEnergy = 1 + ((100 - own.energy) / 100) * c.lowEnergyFactor;
  const rates: Record<PanelIncident, number> = {
    tension: p.setup.alone ? 0 : c.incidents.tension.rate * rate * losing * tensionMult,
    objects: c.incidents.objects.rate * (p.setup.alone ? 1 : rate) * tensionMult * (p.setup.stewardCover >= 1 ? 0.7 : 1),
    steward: c.incidents.steward.rate * tensionMult * (1.4 - 0.4 * p.setup.stewardCover),
    malaise: c.incidents.malaise.rate * lowEnergy,
    rivalChant: p.rivalChantUntil === null && !p.setup.alone ? c.incidents.rivalChant.rate * rate : 0,
  };
  PANEL_INCIDENTS.forEach((kind, i) => {
    if ((u[i] as number) >= rates[kind]) return;
    const fx = c.incidents[kind];
    own.level = clamp(own.level + fx.level, 0, 100);
    own.energy = clamp(own.energy + fx.energy, 0, 100);
    bump(p, kind, fx.heat, fx.tension, fx.sanctionRisk);
    if (kind === 'rivalChant') {
      p.rivalChantUntil = now + c.rivalChantMinutes;
      p.answered = false;
    }
    emit({ kind: 'curvaIncident', side: p.side, incident: kind, weight: kind === 'objects' ? 2 : 1 });
  });
}

export interface PanelActionInput {
  action: PanelAction;
  chantId?: string | undefined;
  text?: string | undefined;
  topic?: BannerTopic | undefined;
  /** 'pyro': carried stack to use (default: the first with units left). */
  itemId?: string | undefined;
}

export type PanelActionResult = { ok: true } | { ok: false; errorKey: string };

const fail = (key: string): PanelActionResult => ({ ok: false, errorKey: `error.matchday.${key}` });

/** Mean of Voice and Chant knowledge (1-20) of the planner group's members. */
export function singersLevel(world: World): number {
  const g = plannerGroup(world);
  if (!g) return 10;
  let sum = 0;
  let n = 0;
  for (const id of g.memberIds) {
    const m = world.members[id];
    if (!m) continue;
    sum += (m.attributes.voice + m.attributes.chantKnowledge) / 2;
    n += 1;
  }
  return n === 0 ? 10 : sum / n;
}

/** Why an action cannot be used right now (null = it can). Shared with the panel view. */
export function actionBlock(
  cfg: MatchdayBalance,
  s: LiveMatchState,
  action: PanelAction,
  /** Real energy cost when it differs from the configured one (a chant uses its own). */
  energyCost?: number,
): string | null {
  const p = s.panel;
  if (!p) return 'panel.unavailable';
  if (!PLAYING.has(s.period)) return 'panel.notPlaying';
  if ((p.cooldowns[action] ?? 0) > s.minutesPlayed) return 'panel.cooldown';
  if (action === 'choreography') {
    if (p.setup.choreographyId === null) return 'panel.noChoreography';
    if (p.choreographyLaunched) return 'panel.alreadyLaunched';
  }
  if (action === 'answer' && (p.rivalChantUntil === null || p.rivalChantUntil < s.minutesPlayed || p.answered))
    return 'panel.nothingToAnswer';
  if (action === 'pyro' && nextPyroItem(p) === null) return 'panel.noPyro';
  if (action === 'flags' && p.setup.flags <= 0) return 'panel.noFlags';
  if (s[p.side].curva.energy < Math.max(0, energyCost ?? cfg.panel.actions[action].energy)) return 'panel.noEnergy';
  return null;
}

export function performPanelAction(
  world: World,
  data: GameData,
  s: LiveMatchState,
  input: PanelActionInput,
  emit: PanelEmit,
  /** He only proposes it: chance that they do it. Missing: he directs it. */
  chance?: number,
): PanelActionResult {
  const cfg = data.balance.matchday;
  const preBlock = actionBlock(cfg, s, input.action, 0);
  if (preBlock) return fail(preBlock);
  const p = s.panel as PanelState;
  const own = s[p.side].curva;
  const a = cfg.panel.actions[input.action];
  const rng = Rng.fromState(p.rng);
  let delta = a.delta;
  let energy = a.energy;
  let outcome: 'ok' | 'failed' = 'ok';
  let chantId: string | null = null;
  let heat = a.heat;
  const risks: number[] = a.sanctionRisk > 0 ? [a.sanctionRisk] : [];
  let protestPoints = a.protestPoints;
  /** State changes of the action, applied only once the energy was really spent. */
  const commit: (() => void)[] = [];
  /** Why it went well or badly, when it depends on the action itself. */
  let cause: StandReason | null = null;

  switch (input.action) {
    case 'chant': {
      const fromSetlist = input.chantId === undefined;
      const id = input.chantId ?? p.setup.setlist[p.setlistIndex % Math.max(1, p.setup.setlist.length)];
      const def = id ? chantDef(data, id) : undefined;
      if (!id || !def) return fail(fromSetlist ? 'panel.noChant' : 'plan.unknownChant');
      chantId = id;
      energy = def.energy;
      const skill = chantSkill(world, data, def, singersLevel(world));
      delta = cfg.chants.maxLevelBoost * def.itEffect * skill;
      if (skill >= cfg.panel.stand.skill.high) cause = { key: 'known', good: true };
      else if (skill < cfg.panel.stand.skill.low) cause = { key: 'unknown', good: false };
      if (def.type === 'protest') protestPoints += 1;
      if (def.category === 'offensive') {
        risks.push(def.sanctionRisk);
        heat += 1;
      }
      commit.push(() => {
        if (fromSetlist) p.setlistIndex += 1;
        if (!p.summary.chantsUsed.includes(id)) p.summary.chantsUsed.push(id);
      });
      break;
    }
    case 'choreography': {
      const strength = p.setup.choreographyStrength;
      if (strength <= 0) {
        outcome = 'failed';
        cause = { key: 'failed', good: false };
      }
      delta = choreographyDelta(cfg, strength);
      commit.push(() => {
        p.choreographyLaunched = true;
      });
      break;
    }
    case 'flags': {
      const share = cfg.panel.flagBaseShare;
      delta = a.delta * (share + (1 - share) * p.setup.flagSkill);
      if (p.setup.flagSkill < cfg.panel.stand.fewFlags) cause = { key: 'fewFlags', good: false };
      break;
    }
    case 'answer':
      delta = answerDelta(cfg);
      commit.push(() => {
        p.answered = true;
      });
      break;
    case 'pyro': {
      // M5: a carried item (balance items.json, use 'pyro') is needed and consumed, even when stopped.
      const item = input.itemId
        ? (p.setup.items ?? []).find((it) => it.itemId === input.itemId && (p.summary.itemsUsed?.[it.itemId] ?? 0) < it.quantity)
        : nextPyroItem(p);
      if (!item) return fail('panel.noPyro');
      delta = a.delta * item.impact;
      heat = item.heatOnUse * p.setup.pyroFactor;
      if (rng.float() < cfg.panel.pyroStewardChance) {
        outcome = 'failed';
        delta = 0;
      }
      commit.push(() => {
        p.summary.pyroUsed += 1;
        p.summary.itemsUsed ??= {};
        p.summary.itemsUsed[item.itemId] = (p.summary.itemsUsed[item.itemId] ?? 0) + 1;
      });
      break;
    }
    case 'banner': {
      const check = checkBannerText(data, input.text ?? '');
      if (!check.ok) return fail(`banner.${check.reason}`);
      const topic = input.topic ?? 'support';
      const t = cfg.banners.topics[topic];
      const shown = rng.float() >= cfg.banners.liveStopChance;
      commit.push(() => p.summary.banners.push({ text: check.text, topic, shown }));
      if (!shown) {
        outcome = 'failed';
        delta = 0;
      } else {
        heat += t.heat;
        if (t.sanctionRisk > 0) risks.push(t.sanctionRisk);
      }
      break;
    }
    default:
      break;
  }

  // Real cost known: check it before touching anything.
  energy = paceCost(cfg.panel.stand, p, energy);
  const block = actionBlock(cfg, s, input.action, energy);
  if (block) return fail(block);
  if (chance !== undefined && rng.float() >= chance) {
    p.rng = rng.getState();
    p.cooldowns[input.action] = s.minutesPlayed + data.balance.powers.ask.refusedCooldown;
    emit({ kind: 'curvaAction', side: p.side, action: input.action, chantId, outcome: 'refused', weight: 1 });
    p.last = {
      action: input.action, chantId, outcome: 'refused', minute: s.minute, gained: 0, verdict: 'poor',
      reasons: [{ key: 'refused', good: false }], team: null,
    };
    return { ok: true };
  }
  const { stand } = cfg.panel;
  const before = own.level;
  const kind = kindOf(data, input.action, chantId);
  const how = kind && delta > 0 ? judge(stand, s, p, chantId ?? input.action, kind) : { factor: 1, reasons: [] };
  if (!nudgeCurva(own, delta * how.factor, energy)) return fail('panel.noEnergy');
  if (kind && delta > 0) remember(stand, s, p, chantId ?? input.action, kind);
  // What depends on the action itself comes first.
  if (own.level >= 100 && kind) how.reasons.unshift({ key: 'full', good: true });
  if (outcome === 'failed') cause ??= { key: 'stopped', good: false };
  if (input.action === 'silence') cause = { key: 'rested', good: true };
  if (input.action === 'protest') cause = { key: 'protested', good: true };
  if (outcome === 'failed') how.reasons = [];
  if (cause) how.reasons.unshift(cause);
  if (cause && !cause.good) how.factor = Math.min(how.factor, 1);
  for (const apply of commit) apply();
  p.rng = rng.getState();
  p.summary.protestPoints += protestPoints;
  for (const r of risks) addRisk(p, input.action === 'pyro' ? r * p.setup.pyroFactor : r);
  register(cfg, s, p, { action: input.action, chantId, outcome, heat }, emit);
  tell(stand, data.balance.football.liveMatch.flow, s, p, { ...how, action: input.action, chantId, outcome, before });
  return { ok: true };
}
