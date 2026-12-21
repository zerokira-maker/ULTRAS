/**
 * Law system (sez. 19). Order: ... trips -> clashes -> LAW -> economy -> career -> events.
 *   onDayStart   DASPO past their end are lifted (before career reads attendance).
 *   onWeekEnd    heat decay; questura convocation of the protagonist (heat >= threshold);
 *                searches of the stored material of the followed curva's groups.
 *   onMonthEnd   questore severity drift.
 * Routine draws are pure lots keyed by (seed, date, ...): they never consume the main
 * RNG stream, so adding/removing law checks does not reshuffle the rest of the game.
 * Flags for events: law.convoked (set on a convocation, cleared next week).
 * Text keys (content agent): inbox.law.convocation.{title|body}.
 */
import { diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { lotKey } from '@/core/lots';
import { clamp, lot } from '@/sim/football/math';
import { activeGroups } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import type { SimSystem } from '@/core/system';
import { decayHeat, driftQuestore, severityFactor } from './heat';
import { expireDaspos, type Roll } from './justice';
import { searchStorage } from './search';

const NS = ['inbox', 'law'].join('.');

/** Pure roller over (seed, date, salt, n): deterministic, no RNG state. */
export function lotRoller(ctx: SimContext, salt: string): Roll {
  let n = 0;
  return () => lot(ctx.world.seed, ctx.world.date, salt, n++);
}

/** Linear chance from a threshold: 0 at `threshold`, `atMax` at 100. */
function ramp(value: number, threshold: number, atMax: number): number {
  if (value < threshold) return 0;
  return atMax * ((value - threshold) / Math.max(1, 100 - threshold));
}

function weeklyConvocation(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.law;
  delete world.flags['law.convoked'];
  const p = getProtagonist(world);
  const last = world.law.lastConvocation;
  if (last && diffDays(last, world.date) < cfg.convocation.minDaysBetween) return;
  const chance = ramp(p.status.heat, cfg.thresholds.convocation, cfg.convocation.weeklyChance) * severityFactor(world, data);
  if (lot(world.seed, world.date, lotKey('law', 'convocation')) >= clamp(chance, 0, 1)) return;
  world.law.lastConvocation = world.date;
  world.flags['law.convoked'] = 1;
  pushMessage(ctx, { kind: 'info', titleKey: `${NS}.convocation.title`, bodyKey: `${NS}.convocation.body`, params: {}, important: true });
}

function weeklySearches(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.law;
  for (const g of activeGroups(world)) {
    if (g.clubId !== world.followedClubId || !g.inventory.some((i) => i.illegal)) continue;
    const last = world.law.lastSearch[g.id];
    if (last && diffDays(last, world.date) < cfg.search.minDaysBetween) continue;
    const chance = ramp(g.stats.heat, cfg.thresholds.search, cfg.search.weeklyChance) * severityFactor(world, data);
    if (lot(world.seed, world.date, lotKey('law', 'search'), g.id) >= clamp(chance, 0, 1)) continue;
    const storage = g.hq && lot(world.seed, world.date, lotKey('law', 'searchPlace'), g.id) < cfg.search.hqShare ? 'hq' : 'home';
    searchStorage(ctx, g, storage, lotRoller(ctx, `${lotKey('law', 'searchRoller')}${g.id}`));
  }
}

export const lawSystem: SimSystem = {
  id: 'law',
  onDayStart(ctx) {
    expireDaspos(ctx);
  },
  onWeekEnd(ctx) {
    decayHeat(ctx.world, ctx.data);
    weeklyConvocation(ctx);
    weeklySearches(ctx);
  },
  onMonthEnd(ctx) {
    driftQuestore(ctx.world, ctx.data);
  },
};
