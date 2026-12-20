/**
 * Hegemony (sez. 13): the group with the most respect leads the curva (central
 * position, main chant leader, common decisions). Hysteresis: a challenger takes
 * over only with respect > hegemon respect + balance group.curva.hegemonyMargin.
 * Ties between challengers: larger size, then stored order. No RNG.
 *
 * Also refreshes Fanbase.aggregate (numbers, respect, ideology) for rivals (sez. 14).
 */
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { positionAxis, symmetricRound } from '@/sim/ideology/math';
import { curvaGroups, type CurvaGroupView } from './queries';

function strongest(groups: CurvaGroupView[]): CurvaGroupView | null {
  let best: CurvaGroupView | null = null;
  for (const g of groups) {
    if (!best || g.respect > best.respect || (g.respect === best.respect && g.size > best.size)) best = g;
  }
  return best;
}

/** Who should lead the curva now (pure). */
export function computeHegemon(world: World, data: GameData, clubId: string): string | null {
  const fb = world.fanbases[clubId];
  if (!fb) return null;
  const groups = curvaGroups(world, clubId);
  const best = strongest(groups);
  if (!best) return null;
  const current = groups.find((g) => g.id === fb.hegemonGroupId);
  if (
    current &&
    best.id !== current.id &&
    best.respect <= current.respect + data.balance.group.curva.hegemonyMargin
  )
    return current.id;
  return best.id;
}

/** Updates hegemonGroupId; emits 'curva:hegemonyChanged' when it changes. */
export function updateHegemony(ctx: SimContext, clubId: string): void {
  const fb = ctx.world.fanbases[clubId];
  if (!fb) return;
  const next = computeHegemon(ctx.world, ctx.data, clubId);
  if (next === fb.hegemonGroupId) return;
  const from = fb.hegemonGroupId;
  fb.hegemonGroupId = next;
  ctx.bus.emit('curva:hegemonyChanged', { clubId, from, to: next });
}

export function refreshFanbaseAggregate(world: World, clubId: string): void {
  const fb = world.fanbases[clubId];
  if (!fb) return;
  let numbers = 0;
  let respect = 0;
  let posWeight = 0;
  let pos = 0;
  let intensity = 0;
  for (const g of curvaGroups(world, clubId)) {
    numbers += g.size;
    respect += g.size * g.respect;
    intensity += g.size * g.ideology.intensity;
    pos += g.size * g.ideology.intensity * g.ideologyPosition;
    posWeight += g.size * g.ideology.intensity;
  }
  const position = posWeight > 0 ? pos / posWeight : 0;
  fb.aggregate = {
    numbers,
    respect: numbers > 0 ? Math.round(respect / numbers) : 0,
    ideology: { axis: positionAxis(position), intensity: numbers > 0 ? Math.round(intensity / numbers) : 0 },
    // symmetricRound: Math.round would break mirror symmetry on .5 values.
    ideologyPosition: symmetricRound(position * 100) / 100 || 0,
  };
}
