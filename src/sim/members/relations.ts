/**
 * Social graph (sez. 11). Symmetric relations -100..100 stored SPARSELY in
 * world.relations: pairKey(a, b) -> RelationEdge. A missing edge means 0 and no label.
 * Always go through these helpers; never write world.relations directly.
 *
 *   getRelation / setRelation / changeRelation     value (signatures unchanged since M2)
 *   getRelationLabel / setRelationLabel            friendship, rivalry, mentor, grudge
 *   relationsOf(world, id)                         every edge of a member (UI lists)
 *   decayRelations (weekly), refreshRelationLabels (monthly), groupInteractions (monthly)
 *   dropMemberRelations                            when a member leaves the world
 *
 * Labels (balance members.relations.labels): friendship / rivalry follow the value
 * with hysteresis; mentor needs an age and level gap (mentorId = the senior one);
 * grudge is set by events/clashes or very low values and decays slowly.
 */
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { RelationLabel } from '@/data/schemas/people';
import { clamp } from '@/sim/football/math';
import { memberLevel } from '@/sim/career/roles';

export const RELATION_MIN = -100;
export const RELATION_MAX = 100;

export interface RelationEdge {
  value: number;
  label?: RelationLabel;
  /** Only for label 'mentor': the mentor's id. */
  mentorId?: string;
}

/** Canonical key of an unordered pair. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** The two ids of a pair key. */
export function pairIds(key: string): [string, string] {
  const i = key.indexOf('|');
  return [key.slice(0, i), key.slice(i + 1)];
}

const round1 = (v: number): number => {
  const r = Math.round(v * 10) / 10;
  return r === 0 ? 0 : r;
};

export function getRelation(world: World, a: string, b: string): number {
  if (a === b) return 0;
  return world.relations[pairKey(a, b)]?.value ?? 0;
}

/** Sets the relation (rounded to 1 decimal, clamped). Both must be known members. */
export function setRelation(world: World, a: string, b: string, value: number): void {
  if (a === b || !world.members[a] || !world.members[b]) return;
  const key = pairKey(a, b);
  const v = round1(clamp(value, RELATION_MIN, RELATION_MAX));
  const edge = world.relations[key];
  if (edge) edge.value = v;
  else if (v !== 0) world.relations[key] = { value: v };
}

export function changeRelation(world: World, a: string, b: string, delta: number): number {
  setRelation(world, a, b, getRelation(world, a, b) + delta);
  return getRelation(world, a, b);
}

export function getRelationLabel(world: World, a: string, b: string): RelationLabel | null {
  if (a === b) return null;
  return world.relations[pairKey(a, b)]?.label ?? null;
}

/** Sets or clears (null) a label. mentorId is required for 'mentor'. Creates the edge if needed. */
export function setRelationLabel(
  world: World,
  a: string,
  b: string,
  label: RelationLabel | null,
  mentorId?: string,
): void {
  if (a === b || !world.members[a] || !world.members[b]) return;
  const key = pairKey(a, b);
  const edge = (world.relations[key] ??= { value: 0 });
  if (label === null) {
    delete edge.label;
    delete edge.mentorId;
    return;
  }
  edge.label = label;
  if (label === 'mentor' && mentorId) edge.mentorId = mentorId;
  else delete edge.mentorId;
}

export interface RelationOf {
  otherId: string;
  value: number;
  label: RelationLabel | null;
  /** Only for mentor edges: true if `id` is the mentor. */
  isMentor?: boolean;
}

/** Every edge of `id` (O(edges); for UI queries, not for daily loops). */
export function relationsOf(world: World, id: string): RelationOf[] {
  const out: RelationOf[] = [];
  for (const [key, edge] of Object.entries(world.relations)) {
    const [a, b] = pairIds(key);
    if (a !== id && b !== id) continue;
    const item: RelationOf = { otherId: a === id ? b : a, value: edge.value, label: edge.label ?? null };
    if (edge.label === 'mentor') item.isMentor = edge.mentorId === id;
    out.push(item);
  }
  return out;
}

/** Removes every edge of a member (purge of former members). */
export function dropMemberRelations(
  world: World,
  id: string,
  keep: (otherId: string) => boolean = () => false,
): void {
  for (const key of Object.keys(world.relations)) {
    const [a, b] = pairIds(key);
    if (a !== id && b !== id) continue;
    if (keep(a === id ? b : a)) continue;
    delete world.relations[key];
  }
}

/** Weekly: every edge moves towards 0; small unlabelled edges are pruned. No RNG. */
export function decayRelations(world: World, data: GameData): void {
  const cfg = data.balance.members.relations;
  for (const [key, edge] of Object.entries(world.relations)) {
    const factor = edge.label === 'grudge' ? cfg.grudgeDecayFactor : edge.label ? cfg.labelledDecayFactor : 1;
    const step = (cfg.decayPerWeek + cfg.decayRate * Math.abs(edge.value)) * factor;
    const mag = Math.max(0, Math.abs(edge.value) - step);
    edge.value = round1(Math.sign(edge.value) * mag);
    if (!edge.label && Math.abs(edge.value) < cfg.pruneBelow) delete world.relations[key];
  }
}

/** Monthly: friendship / rivalry / mentor / grudge from the values (with hysteresis). No RNG. */
export function refreshRelationLabels(world: World, data: GameData): void {
  const cfg = data.balance.members.relations.labels;
  for (const [key, edge] of Object.entries(world.relations)) {
    const [a, b] = pairIds(key);
    const ma = world.members[a];
    const mb = world.members[b];
    if (!ma || !mb) continue;
    const v = edge.value;
    switch (edge.label) {
      case 'friendship':
        if (v < cfg.friendshipAt - cfg.hysteresis) delete edge.label;
        break;
      case 'mentor':
        if (v < cfg.mentorAt - cfg.hysteresis) {
          delete edge.label;
          delete edge.mentorId;
        }
        break;
      case 'rivalry':
        if (v > cfg.rivalryAt + cfg.hysteresis) delete edge.label;
        else if (v <= cfg.grudgeAt) edge.label = 'grudge';
        break;
      case 'grudge':
        if (v > cfg.rivalryAt + cfg.hysteresis) delete edge.label;
        break;
    }
    if (edge.label) continue;
    if (v <= cfg.grudgeAt) edge.label = 'grudge';
    else if (v <= cfg.rivalryAt) edge.label = 'rivalry';
    else if (v >= cfg.mentorAt) {
      const gapAge = ma.age - mb.age;
      const gapLevel = memberLevel(data, ma) - memberLevel(data, mb);
      if (
        Math.abs(gapAge) >= cfg.mentorMinAgeGap &&
        Math.abs(gapLevel) >= cfg.mentorMinLevelGap &&
        Math.sign(gapAge) === Math.sign(gapLevel)
      ) {
        edge.label = 'mentor';
        edge.mentorId = gapAge > 0 ? a : b;
      } else if (v >= cfg.friendshipAt) edge.label = 'friendship';
    }
  }
}

/**
 * Monthly social contact inside one group: each member meets `perMember`
 * groupmates, weighted 1 + max(0, relation) / preference (friends meet more
 * often, so cliques emerge). Positive contact by default, conflict with
 * p = conflictBase + (aggression_a + aggression_b - 20) * conflictPerPoint.
 * The protagonist is skipped (his relations come from his own actions).
 */
export function groupInteractions(
  world: World,
  data: GameData,
  rng: Rng,
  memberIds: readonly string[],
): void {
  const cfg = data.balance.members.relations.interactions;
  if (memberIds.length < 2 || cfg.perMember <= 0) return;
  for (const id of memberIds) {
    if (id === world.protagonistId) continue;
    const m = world.members[id];
    if (!m) continue;
    const mates = memberIds.filter((x) => x !== id && x !== world.protagonistId);
    if (mates.length === 0) continue;
    const weight = new Map(
      mates.map((x) => [x, 1 + Math.max(0, getRelation(world, id, x)) / cfg.preference]),
    );
    for (let i = 0; i < cfg.perMember; i++) {
      const otherId = rng.weighted(mates, (x) => weight.get(x) ?? 1);
      const o = world.members[otherId];
      if (!o) continue;
      const pConflict =
        cfg.conflictBase + (m.attributes.aggression + o.attributes.aggression - 20) * cfg.conflictPerPoint;
      if (rng.chance(pConflict)) changeRelation(world, id, otherId, -rng.range(cfg.loss.min, cfg.loss.max));
      else changeRelation(world, id, otherId, rng.range(cfg.gain.min, cfg.gain.max));
    }
  }
}
