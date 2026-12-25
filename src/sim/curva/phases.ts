/**
 * Phases of the groups that live on their own (sez. 13, pillar 4). Formulas and numbers:
 * src/data/schemas/curvaBalance.ts (`phases`). The facts say why a group rises or falls: the
 * strongest one of its kind is the cause told to the protagonist. Lots only, no engine RNG.
 */
import { addDays, daysInMonth, month, year, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, lot, round1 } from '@/sim/football/math';
import { groupLeaderId, groupMembers } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { announcePhase } from './news';
import { followedGroups, isNpcGroup, sizeOf } from './queries';
import { curvaState } from './state';
import { FALL_CAUSES, PHASE_KINDS, RISE_CAUSES, type CurvaPhase, type PhaseCause, type PhaseKind } from './types';

/** Ages of the facts `youth` and `aging`. */
const YOUNG_UP_TO = 25;
const OLD_FROM = 40;

/** What speaks for a rise or a fall, 0-1 each: a typical group is around 0.5. */
export function phaseFacts(world: World, data: GameData, group: Group): Record<PhaseCause, number> {
  const ranges = data.balance.curva.phases.factRanges;
  const scale = (key: keyof typeof ranges, raw: number): number =>
    clamp((raw - ranges[key].from) / (ranges[key].to - ranges[key].from), 0, 1);
  const people = groupMembers(world, group);
  const share = (test: (age: number) => boolean): number =>
    people.length === 0 ? 0 : people.filter((m) => test(m.age)).length / people.length;
  const leader = world.members[groupLeaderId(group) ?? '']?.attributes;
  const captain = scale('captain', leader ? (leader.leadership + leader.charisma) / 40 : 0);
  const unity = scale('unity', group.stats.cohesion / 100);
  return {
    captain,
    youth: scale('youth', share((age) => age <= YOUNG_UP_TO)),
    unity,
    weakLeader: 1 - captain,
    aging: scale('aging', share((age) => age >= OLD_FROM)),
    quarrels: 1 - unity,
  };
}

/** The strongest fact of a list (ties: list order). */
export function strongestFact<C extends PhaseCause>(facts: Record<PhaseCause, number>, causes: readonly C[]): C {
  return causes.reduce((best, c) => (facts[c] > facts[best] ? c : best));
}

export interface PhaseInput {
  respect: number;
  /** Share of the group in the size of its curva, 0-1, and number of its groups. */
  share: number;
  count: number;
  /** Strongest fact of each kind. */
  rise?: number;
  fall?: number;
}

export function phaseWeights(data: GameData, g: PhaseInput): Record<PhaseKind, number> {
  const cfg = data.balance.curva.phases;
  const anchor = cfg.anchor.base + cfg.anchor.perShare * g.share;
  const tilt = (anchor - g.respect) / cfg.pull + (1 / g.count - g.share) * cfg.crowd;
  return {
    rise: cfg.weights.rise * Math.exp(tilt) * (1 + cfg.facts * (g.rise ?? 0)),
    steady: cfg.weights.steady,
    fall: cfg.weights.fall * Math.exp(-tilt) * (1 + cfg.facts * (g.fall ?? 0)),
  };
}

/** Weighted pick with a draw in [0, 1). */
export function pickPhase(weights: Record<PhaseKind, number>, draw: number): PhaseKind {
  let left = draw * PHASE_KINDS.reduce((sum, k) => sum + weights[k], 0);
  return PHASE_KINDS.find((k) => (left -= weights[k]) < 0) ?? 'steady';
}

/** Last day of the month `n` months after the one of `date`. */
function monthEndAfter(date: GameDate, n: number): GameDate {
  const months = year(date) * 12 + month(date) - 1 + n;
  const y = Math.floor(months / 12);
  const m = (months % 12) + 1;
  const first = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
  return addDays(first, daysInMonth(y, m) - 1);
}

function newPhase(world: World, data: GameData, group: Group, share: number, count: number): CurvaPhase {
  const { months } = data.balance.curva.phases;
  const facts = phaseFacts(world, data, group);
  const rise = strongestFact(facts, RISE_CAUSES);
  const fall = strongestFact(facts, FALL_CAUSES);
  const weights = phaseWeights(data, { respect: group.stats.respect, share, count, rise: facts[rise], fall: facts[fall] });
  const u = (key: 'phase' | 'phaseLength'): number => lot(world.seed, world.date, lotKey('curva', key), group.id);
  const kind = pickPhase(weights, u('phase'));
  const length = months.min + Math.floor(u('phaseLength') * (months.max - months.min + 1));
  return {
    kind,
    cause: kind === 'rise' ? rise : kind === 'fall' ? fall : null,
    since: world.date,
    until: monthEndAfter(world.date, length),
  };
}

/** Month end: phases that are over give way to new ones, then every group takes its step. */
export function livePhases(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.curva.phases;
  const { phases } = curvaState(world);
  const groups = followedGroups(world);
  const total = groups.reduce((sum, g) => sum + sizeOf(g), 0);
  const npc = groups.filter((g) => isNpcGroup(world, g));
  for (const id of Object.keys(phases)) if (!npc.some((g) => g.id === id)) delete phases[id];
  for (const group of npc) {
    const before = phases[group.id];
    let phase = before;
    if (!phase || world.date >= phase.until) {
      phase = newPhase(world, data, group, total > 0 ? sizeOf(group) / total : 0, groups.length);
      phases[group.id] = phase;
      // The first phase is not a turn: the group was already like that.
      if (before && before.kind !== phase.kind && phase.cause) announcePhase(ctx, group, phase.kind, phase.cause);
    }
    const s = group.stats;
    s.respect = round1(clamp(s.respect + cfg.respect[phase.kind], 0, 100));
    s.reputation = round1(clamp(s.reputation + cfg.reputation[phase.kind], 0, 100));
    group.baseMembers = Math.max(0, group.baseMembers + Math.round(sizeOf(group) * cfg.size[phase.kind]));
  }
}
