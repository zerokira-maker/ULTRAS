/**
 * Trips system (sez. 17). Order: ... ideology -> TRIPS -> clashes -> law ...
 *   onDayStart   closes the trips of matches already played; the group's default plan and the
 *                questura's prescriptions for the next away matches; on the match day the group
 *                departs (treasury pays, hazards, meetings: sim/trips/journey.ts), the other groups
 *                pay for theirs (sim/curva/spending.ts).
 *                On home match days the visitors may offer an ambush (sim/trips/visitors.ts).
 *   onDayEnd     the match was played: way back, away attendance of the members, national
 *                reputation, TripRecord in world.trips.history.
 * Draws are pure lots keyed by (seed, match, ...): see journey.ts. Clashes opened on the road
 * are inbox decisions answered by the protagonist (clash flow, sim/clashes).
 * Message keys (trips.msg.*): banned, prescriptions, capped, departed, breakdown, delay,
 * check.{found|clean}, hospitality, returned, missedBanned.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext, SimSystem } from '@/core/system';
import { clubDef } from '@/sim/football/defs';
import { lotKey } from '@/core/lots';
import { clamp, lot, round1 } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { groupSize } from '@/sim/clashes/power';
import { moveCash } from '@/sim/economy/ledger';
import { commonFor, partnersOf } from '@/sim/curva/common';
import { payTrips } from '@/sim/curva/spending';
import { hasActiveDaspo, isInjured } from '@/sim/members/people';
import { guestsOut } from '@/sim/politics/measures';
import { plannerGroup } from '@/sim/support/planBase';
import { settleWay, wayBack, wayOut } from './character';
import { homeward, outbound, travellers, type TripCtx } from './journey';
import { awayFixture, decidePrescriptions, ensureTripPlan, quote, upcomingAway } from './plan';
import type { TripRecord } from './types';
import { visitorsAmbush } from './visitors';

const MSG = ['trips', 'msg'].join('.');

function tripCtx(ctx: SimContext, matchId: string): TripCtx | null {
  const f = awayFixture(ctx.world, matchId);
  const travel = ctx.world.matchdayPlans[matchId]?.travel;
  const group = plannerGroup(ctx.world);
  if (!f || !travel || !group) return null;
  return { matchId, match: f.match, opponentId: f.opponentId, group, travel };
}

function record(ctx: SimContext, t: TripCtx, status: TripRecord['status'], reputation: number): void {
  const { world, data } = ctx;
  const history = world.trips.history;
  if (history.some((r) => r.matchId === t.matchId)) return;
  history.push({
    matchId: t.matchId,
    date: t.match.date,
    destinationClubId: t.opponentId,
    transport: t.travel.transport,
    participants: t.travel.participants,
    status,
    bannedBy: status === 'banned' ? t.travel.prescriptions.bannedBy : null,
    paidByGroup: t.travel.paid,
    clashIds: [...t.travel.clashIds],
    hospitality: [...t.travel.hospitality],
    reputation,
  });
  const max = data.balance.trips.maxHistory;
  if (history.length > max) history.splice(0, history.length - max);
}

function depart(ctx: SimContext, matchId: string): void {
  const { world, data } = ctx;
  const t = tripCtx(ctx, matchId);
  if (!t || t.match.date !== world.date) return;
  if (t.travel.status === 'banned' || t.travel.status === 'cancelled') {
    record(ctx, t, t.travel.status, 0);
    return;
  }
  if (t.travel.status !== 'planned' || !t.travel.transport) return;
  const cfg = data.balance.trips;
  // The members pay what the treasury does not: the price per head follows the cash of today.
  const q = quote(world, data, t.travel.transport, t.opponentId, t.travel.participants);
  t.travel.perHead = q.perHead;
  const paid = round1(-moveCash(world, data, t.group, 'trips', -q.groupPays));
  t.travel.paid = paid;
  if (paid < round1(t.travel.cost * cfg.plan.groupShare)) {
    pushMessage(ctx, {
      kind: 'info',
      titleKey: `${MSG}.capped.title`,
      bodyKey: `${MSG}.capped.body`,
      params: { opponent: clubDef(data, t.opponentId).name, cost: paid, perHead: q.perHead },
    });
  }
  t.travel.status = 'departed';
  pushMessage(ctx, {
    kind: 'info',
    titleKey: `${MSG}.departed.title`,
    bodyKey: `${MSG}.departed.bodyWay`,
    params: {
      opponent: clubDef(data, t.opponentId).name,
      participants: travellers(world, data, t),
      transport: `$t(trip.transport.${t.travel.transport})`,
      cost: paid,
      way: wayOut(data, t.travel.transport, t.travel.km),
    },
  });
  outbound(ctx, t);
}

/** Away presences of the group's members (records), reputation and respect of the trip (also for the groups that came along). */
function settleAway(ctx: SimContext, t: TripCtx): number {
  const { world, data } = ctx;
  const cfg = data.balance.trips.away;
  const size = Math.max(1, groupSize(t.group));
  const share = clamp(t.travel.participants / size, 0, 1);
  for (const id of t.group.memberIds) {
    const m = world.members[id];
    if (!m || id === world.protagonistId || m.leftOn !== null) continue;
    if (isInjured(m, world.date) || hasActiveDaspo(m, world.date)) continue;
    if (lot(world.seed, t.matchId, lotKey('trips', 'draw'), 'present', id) >= share) continue;
    m.attendance.away += 1;
    m.attendance.season.away += 1;
    m.attendance.career += 1;
  }
  const partners = partnersOf(world, commonFor(world, t.matchId, 'trip'), t.group.id);
  const gain = round1(
    Math.min(cfg.reputationCap, t.travel.participants * cfg.reputationPerPresence * (1 + t.travel.km * cfg.distanceBonusPerKm)) *
      (partners.length > 0 ? data.balance.curva.common.trip.reputation : 1),
  );
  for (const { stats } of [t.group, ...partners]) {
    stats.reputation = round1(clamp(stats.reputation + gain, 0, 100));
    stats.respect = round1(clamp(stats.respect + cfg.respectPerTrip, 0, 100));
  }
  return gain;
}

function finish(ctx: SimContext, matchId: string): void {
  const { world, data } = ctx;
  const t = tripCtx(ctx, matchId);
  if (!t || t.travel.status !== 'departed' || t.match.result === null) return;
  homeward(ctx, t);
  const reputation = settleAway(ctx, t);
  settleWay(world, data, t.group, t.travel, t.match);
  t.travel.status = 'done';
  record(ctx, t, 'done', reputation);
  pushMessage(ctx, {
    kind: 'info',
    titleKey: `${MSG}.returned.title`,
    bodyKey: `${MSG}.returned.bodyWay`,
    params: {
      opponent: clubDef(data, t.opponentId).name,
      participants: travellers(world, data, t),
      reputation,
      way: wayBack(world, data, t.match, t.travel.km),
    },
  });
}

/** Plans of departed trips whose match has been played, in id order (deterministic). */
function departedMatchIds(ctx: SimContext): string[] {
  return Object.keys(ctx.world.matchdayPlans)
    .sort()
    .filter((id) => ctx.world.matchdayPlans[id]?.travel?.status === 'departed' && findMatch(ctx.world, id)?.match.result);
}

export const tripsSystem: SimSystem = {
  id: 'trips',

  onDayStart(ctx) {
    for (const id of departedMatchIds(ctx)) finish(ctx, id);
    for (const f of upcomingAway(ctx.world, 2)) {
      ensureTripPlan(ctx, f.match.id);
      decidePrescriptions(ctx, f.match.id);
      if (f.match.date !== ctx.world.date) continue;
      depart(ctx, f.match.id);
      // A ban is for the whole curva; a trip we called off is our business.
      if (!guestsOut(ctx.world, ctx.data, f.match)) payTrips(ctx, f.match);
    }
    visitorsAmbush(ctx, 'arrival');
  },

  onDayEnd(ctx) {
    for (const id of departedMatchIds(ctx)) finish(ctx, id);
    visitorsAmbush(ctx, 'outflow');
  },
};
