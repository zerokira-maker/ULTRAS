/**
 * When a story comes. Order: that of the data; one at a time, balance ventures.arrival.
 *   the first one    a drawn day within first.min..max of the day the system first saw the game
 *   the others       gap days after the last one, with the days of career and the level the story asks;
 *                    stuck days after the last one whatever they are
 *   with a match     a hostile fanbase to host or to visit in window.min..max days; after `patience` days of waiting, the
 *                    worst one there is. Without a match the next story that is ready goes first.
 */
import { addDays, diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { VentureDef } from '@/data/schemas/ventures';
import { groupSize } from '@/sim/clashes/power';
import { clubDistanceKm } from '@/sim/career/attendance';
import { memberLevel } from '@/sim/career/roles';
import { clamp, lot } from '@/sim/football/math';
import { allMatches } from '@/sim/football/state';
import type { Match } from '@/sim/football/types';
import { getProtagonist } from '@/sim/members/people';
import { getRivalry } from '@/sim/rivals/relations';
import { isEnemy } from '@/sim/rivals/ties';
import { hisGroup, leadingName, ventureParams } from './rules';
import type { VentureRun } from './types';

interface Setting {
  match: Match | null;
  rivalId: string | null;
}

/** The match against the fiercest fanbase in the window; null: none, or nobody hostile and he can still wait. */
function findFixture(ctx: SimContext, def: VentureDef): Setting | null {
  const { world, data } = ctx;
  const { window, patience } = data.balance.ventures.arrival;
  const us = world.followedClubId;
  const [from, to] = [addDays(world.date, window.min), addDays(world.date, window.max)];
  let best: { match: Match; rivalId: string; value: number; enemy: boolean } | null = null;
  for (const { match: m } of allMatches(world)) {
    if (m.neutral || m.result || m.date < from || m.date > to) continue;
    if (def.match === 'derby' ? m.home !== us : m.away !== us) continue;
    const rivalId = m.home === us ? m.away : m.home;
    const { value, type } = getRivalry(world, data, us, rivalId);
    if (!best || value < best.value || (value === best.value && m.date < best.match.date)) best = { match: m, rivalId, value, enemy: isEnemy(type) };
  }
  if (!best) return null;
  const waiting = (world.ventures!.waiting ??= {});
  const since = (waiting[def.id] ??= world.date);
  return best.enemy || diffDays(since, world.date) >= patience ? best : null;
}

/** Neither enemy nor friend, not too far. */
function findStranger(ctx: SimContext, def: VentureDef): Setting | null {
  const { world, data } = ctx;
  const us = world.followedClubId;
  const neutral = Object.keys(world.clubs)
    .filter((id) => id !== us && getRivalry(world, data, us, id).type === 'neutral')
    .sort()
    .map((id) => ({ id, km: clubDistanceKm(data, us, id) }));
  const near = neutral.filter((c) => c.km <= data.balance.ventures.arrival.strangerKm);
  const list = near.length > 0 ? near : neutral;
  const pick = list[Math.floor(lot(world.seed, def.id, lotKey('ventures', 'arrival'), 'stranger') * list.length)];
  return pick ? { match: null, rivalId: pick.id } : null;
}

export function settingFor(ctx: SimContext, def: VentureDef): Setting | null {
  if (def.match) return findFixture(ctx, def);
  return def.rival ? findStranger(ctx, def) : { match: null, rivalId: null };
}

function goalOf(ctx: SimContext, def: VentureDef): number {
  const goal = def.counter?.goal;
  if (goal !== 'crowd') return goal ?? 0;
  const cfg = ctx.data.balance.ventures.crowd;
  const group = hisGroup(ctx.world);
  return clamp(Math.round((group ? groupSize(group) : 0) * cfg.share), cfg.min, cfg.max);
}

export function offerVenture(ctx: SimContext, def: VentureDef, { match, rivalId }: Setting): VentureRun {
  const { world, data } = ctx;
  const truth = def.truths[Math.floor(lot(world.seed, def.id, lotKey('ventures', 'truth')) * def.truths.length)]!.id;
  const run: VentureRun = {
    id: def.id,
    truth,
    stage: 'offer',
    offeredOn: world.date,
    offerUntil: addDays(world.date, data.balance.ventures.arrival.answerDays),
    startedOn: null,
    endsOn: match?.date ?? addDays(world.date, def.days),
    matchId: match?.id ?? null,
    rivalId,
    ...(rivalId && { rivalGroup: leadingName(world, data, rivalId) }),
    weekOf: null,
    evenings: { total: 0, left: 0 },
    moves: {},
    cards: {},
    met: [],
    plan: [],
    twisted: false,
    alarm: 0,
    count: 0,
    goal: goalOf(ctx, def),
    log: [],
    sacrifice: null,
    finale: null,
  };
  world.ventures!.active = run;
  delete world.ventures!.waiting;
  pushMessage(ctx, { id: `ventures-${def.id}-offer`, kind: 'info', titleKey: `venture.${def.id}.title`, bodyKey: `venture.${def.id}.offer`, params: ventureParams(world, data, run), important: true });
  return run;
}

export function stepArrival(ctx: SimContext): void {
  const { world, data } = ctx;
  const state = world.ventures!;
  const cfg = data.balance.ventures.arrival;
  const last = state.done.at(-1)?.on ?? null;
  const { min, max } = cfg.first;
  const from = last ? addDays(last, cfg.gap) : addDays(state.since, min + Math.floor(lot(world.seed, lotKey('ventures', 'arrival')) * (max - min + 1)));
  if (world.date < from) return;
  const stuck = diffDays(last ?? state.since, world.date) >= cfg.stuck;
  const career = diffDays(data.balance.time.startDate, world.date);
  const level = memberLevel(data, getProtagonist(world));
  for (const def of data.ventures) {
    if (state.done.some((d) => d.id === def.id)) continue;
    if (!stuck && (career < def.unlock.days || level < def.unlock.level)) continue;
    const setting = settingFor(ctx, def);
    if (!setting) continue;
    offerVenture(ctx, def, setting);
    return;
  }
}
