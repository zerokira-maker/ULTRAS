/**
 * Life of the fanbases of the other clubs (balance curva.aggregate): groups without members take a
 * step twice a season, are born from the people of the others and end into the closest one, by plain
 * numbers. What happened is returned: who calls tells it. The size of a curva only changes with the steps: births and endings move people.
 * Lots only (a stream seeded by one of them picks the name of a new group), nothing reads the side
 * of the ideology axis: a new group takes the line of the group it comes from.
 */
import { month, year } from '@/core/date';
import { lotKey } from '@/core/lots';
import { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, lot, round1 } from '@/sim/football/math';
import { isHostage } from '@/sim/banners/store';
import { createAggregateGroup } from './create';
import { pickName } from './generate';
import { phaseWeights, pickPhase } from './phases';
import { getCurvaRelation } from './relations';
import type { AggregateGroup, Fanbase } from './types';

/** Names of who ended and of who was born. */
export interface AggregateLife {
  merged: { group: string; into: string } | null;
  born: string | null;
}

const sizeOfAll = (groups: AggregateGroup[]): number => groups.reduce((sum, g) => sum + g.size, 0);

function step(world: World, data: GameData, fb: Fanbase): void {
  const cfg = data.balance.curva.aggregate;
  const groups = fb.aggregateGroups;
  const total = sizeOfAll(groups);
  // Every group is judged on the numbers before the step.
  const kinds = groups.map((g) =>
    pickPhase(
      phaseWeights(data, { respect: g.stats.respect, share: total > 0 ? g.size / total : 0, count: groups.length }),
      lot(world.seed, world.date, lotKey('curva', 'aggregate'), g.id),
    ),
  );
  groups.forEach((g, i) => {
    const sign = kinds[i] === 'rise' ? 1 : kinds[i] === 'fall' ? -1 : 0;
    g.stats.respect = round1(clamp(g.stats.respect + sign * cfg.respect, 0, 100));
    g.stats.reputation = round1(clamp(g.stats.reputation + sign * cfg.reputation, 0, 100));
    g.size = Math.max(1, Math.round(g.size * (1 + sign * cfg.size)));
  });
}

/** The smallest group, when too small, joins the one it gets on best with. */
function ending(world: World, data: GameData, fb: Fanbase): AggregateLife['merged'] {
  const cfg = data.balance.curva.aggregate;
  const groups = fb.aggregateGroups;
  if (groups.length <= cfg.minGroups) return null;
  // A group whose pezza hangs elsewhere lives until it burns (sim/banners).
  const free = groups.filter((g) => g.bannerHeld || !isHostage(world, g.id));
  if (free.length === 0) return null;
  const last = free.reduce((a, b) => (b.size < a.size ? b : a));
  if (last.size >= cfg.minSize) return null;
  const value = (g: AggregateGroup): number => getCurvaRelation(world, fb.clubId, last.id, g.id)?.value ?? 0;
  const into = groups.filter((g) => g !== last).reduce((a, b) => (value(b) > value(a) ? b : a));
  into.size += last.size;
  fb.aggregateGroups = groups.filter((g) => g !== last);
  return { group: last.name, into: into.name };
}

/** A new group takes its people from the others, in proportion. */
function birth(world: World, data: GameData, fb: Fanbase): string | null {
  const cfg = data.balance.curva.aggregate;
  const groups = fb.aggregateGroups;
  const u = (what: string): number => lot(world.seed, world.date, lotKey('curva', 'birth'), fb.clubId, what);
  if (groups.length === 0 || groups.length >= cfg.maxGroups || u('chance') >= cfg.birthChance) return null;
  let size = 0;
  for (const g of groups) {
    const leaving = Math.min(g.size - 1, Math.round(g.size * cfg.birthShare));
    g.size -= leaving;
    size += leaving;
  }
  if (size < 1) return null;
  const parent = groups[Math.floor(u('parent') * groups.length)] as AggregateGroup;
  const { respect } = data.balance.curva.lifecycle.births;
  const born = createAggregateGroup(world, data, fb.clubId, {
    name: pickName(world, data, Rng.fromSeed(Math.floor(u('name') * 0x1_0000_0000)), fb.clubId),
    founded: year(world.date),
    colors: parent.colors,
    size,
    stats: { ...parent.stats, respect: Math.round(respect.min + u('respect') * (respect.max - respect.min)) },
    ideology: parent.ideology,
  });
  born.ideologyPosition = parent.ideologyPosition;
  return born.name;
}

/** Month end. */
export function liveAggregate(world: World, data: GameData, clubId: string): AggregateLife {
  const fb = world.fanbases[clubId];
  if (!fb || clubId === world.followedClubId || !data.balance.curva.aggregate.months.includes(month(world.date)))
    return { merged: null, born: null };
  step(world, data, fb);
  const merged = ending(world, data, fb);
  return { merged, born: birth(world, data, fb) };
}
