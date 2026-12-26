/** Groups of our curva an event can be about (condition curvaGroup, data/schemas/events.ts). No RNG. */
import { diffDays } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { CurvaGroupPick } from '@/data/schemas/events';
import type { ScopeGroups } from '@/sim/events/types';
import { protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { challengerOf } from './contest';
import { followedGroups, isNpcGroup } from './queries';
import { getCurvaRelation } from './relations';
import type { CurvaRelation, PhaseKind } from './types';

/** First of the list with the highest score. */
function top<T>(list: readonly T[], score: (x: T) => number): T | undefined {
  return list.reduce<T | undefined>((best, x) => (best === undefined || score(x) > score(best) ? x : best), undefined);
}

/** The group whose phase of this kind started last (ties: stored order). */
function inPhase(world: World, groups: Group[], kind: PhaseKind): Group | undefined {
  const since = (g: Group): string => world.curva?.phases[g.id]?.since ?? '';
  return groups
    .filter((g) => isNpcGroup(world, g) && world.curva?.phases[g.id]?.kind === kind)
    .reduce<Group | undefined>((best, g) => (!best || since(g) > since(best) ? g : best), undefined);
}

export function pickCurvaGroups(world: World, data: GameData, pick: CurvaGroupPick): ScopeGroups | null {
  const groups = followedGroups(world);
  const ours = groups.find((g) => g.id === protagonistGroupId(world));
  if (!ours) return null;
  const others = groups.filter((g) => g.id !== ours.id);
  const hegemon = groups.find((g) => g.id === world.fanbases[world.followedClubId]?.hegemonGroupId);
  const rel = (a: Group, b: Group): CurvaRelation | null => getCurvaRelation(world, world.followedClubId, a.id, b.id);
  const isTense = (r: CurvaRelation | null): boolean => r?.type === 'tension' || r?.type === 'conflict';
  const one = (g: Group | null | undefined): ScopeGroups | null => (g ? { other: g.id } : null);
  switch (pick) {
    case 'challenger':
      return hegemon === ours ? one(challengerOf(world, ours)) : null;
    case 'hegemon':
      return hegemon === ours ? null : one(hegemon);
    case 'rising':
      return one(inPhase(world, others, 'rise'));
    case 'falling':
      return one(inPhase(world, others, 'fall'));
    case 'newest': {
      const days = data.balance.curva.keep.newGroupDays;
      // Who has just left our group does not come and ask us for a place.
      const born = world.curva?.story.findLast(
        (e) => (e.kind === 'born' || (e.kind === 'split' && e.group !== ours.name)) && diffDays(e.date, world.date) <= days,
      );
      return one(others.find((g) => born && g.name === (born.kind === 'born' ? born.group : born.other)));
    }
    case 'ally':
      return one(top(others.filter((g) => rel(ours, g)?.type === 'alliance'), (g) => rel(ours, g)?.value ?? 0));
    case 'tense':
      return one(top(others.filter((g) => isTense(rel(ours, g))), (g) => -(rel(ours, g)?.value ?? 0)));
    case 'pair': {
      const pairs = others.flatMap((a, i) => others.slice(i + 1).map((b) => ({ a, b, r: rel(a, b) })));
      const worst = top(pairs.filter((x) => isTense(x.r)), (x) => -(x.r?.value ?? 0));
      return worst ? { other: worst.a.id, third: worst.b.id } : null;
    }
  }
}
