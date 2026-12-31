/**
 * Emergent factions (sez. 11), recomputed MONTHLY (never daily) from relations,
 * age and ideology. Formulas in balance group.factions (schemas/groupBalance.ts):
 *
 *   affinity(a,b) = relationWeight * rel(a,b)
 *                 + ageWeight * max(0, 1 - |ageA - ageB| / ageScale)
 *                 + ideologyWeight * (1 - dist/4) * min(Ia, Ib) / 100
 *   graph: edges with affinity >= edgeThreshold (weight = affinity)
 *   clustering: deterministic label propagation (member order, `iterations` passes,
 *               ties -> lowest label); clusters >= minSize become factions
 *   strength = influence share; leader = most influential; kind from age / ideology
 *   ids are kept when a cluster overlaps an old faction by >= keepIdOverlap (Jaccard)
 *
 *   tension(F, G) = (crossRelation * max(0, -meanCrossRelation)
 *                    + ideology * dist(F, G)/4 * IF*IG/10^4 * 100)
 *                   * ((1 - balanceWeight) + balanceWeight * balance), clamped 0-100
 *   balance = 1 - |sF - sG| / (sF + sG)
 * No RNG: the result is a pure function of the world.
 */
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, round1 } from '@/sim/football/math';
import { axisPosition, ideologyDistance, MAX_DISTANCE, symmetricRound } from '@/sim/ideology/math';
import { getRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { groupMembers, memberInfluence } from './queries';
import type { Faction, FactionKind, Group } from './types';

export function affinity(data: GameData, world: World, a: Member, b: Member): number {
  const cfg = data.balance.group.factions;
  const rel = getRelation(world, a.id, b.id);
  const age = Math.max(0, 1 - Math.abs(a.age - b.age) / cfg.ageScale);
  const ideo =
    (1 - ideologyDistance(a.ideology, b.ideology) / MAX_DISTANCE) *
    (Math.min(a.ideology.intensity, b.ideology.intensity) / 100);
  return cfg.relationWeight * rel + cfg.ageWeight * age + cfg.ideologyWeight * ideo;
}

/** Deterministic label propagation; returns clusters as member index lists. */
function cluster(n: number, adj: { j: number; w: number }[][], iterations: number): number[][] {
  const label = Array.from({ length: n }, (_, i) => i);
  for (let it = 0; it < iterations; it++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      const neigh = adj[i] as { j: number; w: number }[];
      if (neigh.length === 0) continue;
      const score = new Map<number, number>();
      for (const { j, w } of neigh) score.set(label[j] as number, (score.get(label[j] as number) ?? 0) + w);
      let best = label[i] as number;
      let bestScore = score.get(best) ?? 0;
      for (const [l, s] of score) {
        if (s > bestScore || (s === bestScore && l < best)) {
          best = l;
          bestScore = s;
        }
      }
      if (best !== label[i]) {
        label[i] = best;
        changed = true;
      }
    }
    if (!changed) break;
  }
  const groups = new Map<number, number[]>();
  label.forEach((l, i) => {
    const list = groups.get(l) ?? [];
    list.push(i);
    groups.set(l, list);
  });
  return [...groups.values()];
}

function jaccard(a: readonly string[], b: readonly string[]): number {
  const sb = new Set(b);
  const inter = a.filter((x) => sb.has(x)).length;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : inter / union;
}

function factionKind(data: GameData, group: Group, meanAge: number, position: number): FactionKind {
  const k = data.balance.group.factions.kinds;
  if (ideologyDistance(position, group.ideologyPosition) >= k.ideologicalMinDistance) return 'ideological';
  if (meanAge >= k.oldGuardMinAge) return 'oldGuard';
  if (meanAge <= k.youthMaxAge) return 'youth';
  return 'circle';
}

export function factionTension(data: GameData, world: World, f: Faction, g: Faction): number {
  const cfg = data.balance.group.factions.tension;
  let sum = 0;
  let n = 0;
  for (const a of f.memberIds)
    for (const b of g.memberIds) {
      sum += getRelation(world, a, b);
      n += 1;
    }
  const cross = n > 0 ? sum / n : 0;
  const ideo =
    (ideologyDistance(f.ideologyPosition, g.ideologyPosition) / MAX_DISTANCE) *
    ((f.ideologyIntensity * g.ideologyIntensity) / 10_000) *
    100;
  const raw = cfg.crossRelation * Math.max(0, -cross) + cfg.ideology * ideo;
  const total = f.strength + g.strength;
  const balance = total > 0 ? 1 - Math.abs(f.strength - g.strength) / total : 0;
  return clamp(raw * (1 - cfg.balanceWeight + cfg.balanceWeight * balance), 0, 100);
}

/** Recomputes the factions of one group; updates world.factions, Member.factionId, group.factionIds/factionTension. */
export function recomputeFactions(world: World, data: GameData, group: Group): Faction[] {
  const cfg = data.balance.group.factions;
  const members = groupMembers(world, group);
  const n = members.length;
  const adj: { j: number; w: number }[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const w = affinity(data, world, members[i] as Member, members[j] as Member);
      if (w >= cfg.edgeThreshold) {
        (adj[i] as { j: number; w: number }[]).push({ j, w });
        (adj[j] as { j: number; w: number }[]).push({ j: i, w });
      }
    }
  const clusters = cluster(n, adj, cfg.iterations).filter((c) => c.length >= cfg.minSize);
  const influence = members.map((m) => memberInfluence(data, m));
  const totalInfluence = influence.reduce((s, v) => s + v, 0) || 1;

  const old = group.factionIds.map((id) => world.factions[id]).filter((f): f is Faction => f !== undefined);
  const reused = new Set<string>();
  const next: Faction[] = [];
  for (const c of clusters) {
    const ids = c.map((i) => (members[i] as Member).id);
    let leaderIdx = c[0] as number;
    let strength = 0;
    let age = 0;
    let wi = 0;
    let pos = 0;
    let intensity = 0;
    for (const i of c) {
      const m = members[i] as Member;
      if ((influence[i] as number) > (influence[leaderIdx] as number)) leaderIdx = i;
      strength += influence[i] as number;
      age += m.age;
      intensity += m.ideology.intensity;
      wi += m.ideology.intensity;
      pos += m.ideology.intensity * axisPosition(m.ideology.axis);
    }
    let relSum = 0;
    let relN = 0;
    for (let x = 0; x < ids.length; x++)
      for (let y = x + 1; y < ids.length; y++) {
        relSum += getRelation(world, ids[x] as string, ids[y] as string);
        relN += 1;
      }
    const position = wi > 0 ? pos / wi : 0;
    const match = old
      .filter((f) => !reused.has(f.id))
      .map((f) => ({ f, j: jaccard(f.memberIds, ids) }))
      .filter((x) => x.j >= cfg.keepIdOverlap)
      .sort((a, b) => b.j - a.j)[0];
    if (match) reused.add(match.f.id);
    const meanAge = age / c.length;
    next.push({
      id: match ? match.f.id : newId(world, 'fac'),
      groupId: group.id,
      kind: factionKind(data, group, meanAge, position),
      leaderId: (members[leaderIdx] as Member).id,
      memberIds: ids,
      strength: Math.round((strength / totalInfluence) * 1000) / 1000,
      meanAge: round1(meanAge),
      ideologyPosition: symmetricRound(position * 1000) / 1000 || 0,
      ideologyIntensity: round1(intensity / c.length),
      internalRelation: round1(relN > 0 ? relSum / relN : 0),
      formedOn: match ? match.f.formedOn : world.date,
      ...(match?.f.mood ? { mood: match.f.mood } : {}),
    });
  }
  next.sort((a, b) => b.strength - a.strength);

  for (const f of old) if (!reused.has(f.id)) delete world.factions[f.id];
  for (const m of members) m.factionId = null;
  for (const f of next) {
    world.factions[f.id] = f;
    for (const id of f.memberIds) (world.members[id] as Member).factionId = f.id;
  }
  group.factionIds = next.map((f) => f.id);
  let tension = 0;
  for (let i = 0; i < next.length; i++)
    for (let j = i + 1; j < next.length; j++)
      tension = Math.max(tension, factionTension(data, world, next[i] as Faction, next[j] as Faction));
  group.factionTension = round1(tension);
  return next;
}
