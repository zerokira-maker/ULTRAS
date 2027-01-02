/**
 * Condition evaluation (schemas/events.ts Condition). All conditions refer to the
 * protagonist unless they name an actor of the scope. Pure except 'chance'
 * (one RNG draw), so evaluation order matters for determinism: always in array order.
 */
import { dayOfMonth, diffDays, month, weekday } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { Condition } from '@/data/schemas/events';
import { goesToday } from '@/sim/career/attendance';
import { partnerCondition } from '@/sim/career/partner';
import { holdsOrImplies, memberLevel } from '@/sim/career/roles';
import { isMatchday } from '@/core/agenda';
import { getProtagonist, hasActiveDaspo, isInjured } from '@/sim/members/people';
import { isEveningKickoff } from '@/sim/football/fixtures';
import { accountsCondition } from '@/sim/economy/accountsEvents';
import { fundraiserCondition, merchCondition } from '@/sim/economy/merchEvents';
import { equipmentCondition } from '@/sim/group/equipmentEvents';
import { honourOf, recentDeed } from '@/sim/group/honour';
import { hqCondition } from '@/sim/group/hqEvents';
import { solidarityDone, solidarityOpen } from '@/sim/group/solidarity';
import { dealingsCondition } from '@/sim/economy/dealings';
import { stockOf } from '@/sim/group/inventory';
import { getRelation } from '@/sim/members/relations';
import { readAttribute } from '@/sim/members/growth';
import { closestFriend, getRivalry } from '@/sim/rivals/relations';
import { clubCondition } from '@/sim/club/eventEffects';
import { movementCondition, truceCondition } from '@/sim/movement/events';
import { lawCondition } from '@/sim/law/eventEffects';
import { mediaCondition } from '@/sim/media/eventEffects';
import { politicsCondition } from '@/sim/politics/events';
import { pickCurvaGroups } from '@/sim/curva/picks';
import { followedGroups } from '@/sim/curva/queries';
import { weatherCondition } from '@/sim/weather/condition';
import { pastEpisode, yearsHeld } from './past';
import { affiliatedGroup, nextMatch, resolveOpponent, statValue, todaysMatch } from './context';
import type { EffectScope } from './types';

function inRange(v: number, min?: number, max?: number): boolean {
  return (min === undefined || v >= min) && (max === undefined || v <= max);
}

export function evaluateCondition(ctx: SimContext, c: Condition, scope: EffectScope): boolean {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  switch (c.type) {
    case 'month':
      return c.months.includes(month(world.date));
    case 'weekday':
      return c.days.includes(weekday(world.date));
    case 'dayOfMonth':
      return inRange(dayOfMonth(world.date), c.min, c.max);
    case 'daysPlayed':
      return inRange(diffDays(p.career.startedOn, world.date), c.min, c.max);
    case 'level':
      return inRange(memberLevel(data, p), c.min, c.max);
    case 'role': {
      const holds = c.roles.some((r) => holdsOrImplies(data, p, r));
      return c.has === false ? !holds : holds;
    }
    case 'attribute': {
      const id = c.target && c.target !== 'protagonist' ? scope.actors[c.target] : p.id;
      const m = id ? world.members[id] : undefined;
      return m !== undefined && inRange(readAttribute(m, c.key), c.min, c.max);
    }
    case 'stat':
      return inRange(statValue(world, data, c.key), c.min, c.max);
    case 'relation': {
      const id = scope.actors[c.actor];
      return id !== undefined && inRange(getRelation(world, p.id, id), c.min, c.max);
    }
    case 'inGroup': {
      const id = scope.actors[c.actor];
      return (id !== undefined && p.groupId !== null && world.members[id]?.groupId === p.groupId) === c.value;
    }
    case 'matchday': {
      const today = isMatchday(world);
      if (!today) return !c.value;
      if (c.home === undefined && c.evening === undefined) return c.value;
      const match = todaysMatch(world, data);
      const same =
        match !== null &&
        (c.home === undefined || match.home === c.home) &&
        (c.evening === undefined || isEveningKickoff(data, match.kickoff) === c.evening);
      return c.value === same;
    }
    case 'hasNextMatch': {
      const next = nextMatch(world, data);
      return (
        next !== null &&
        (c.home === undefined || next.home === c.home) &&
        (c.withinDays === undefined || diffDays(world.date, next.date) <= c.withinDays)
      );
    }
    case 'motion':
      return (p.career.motion !== null) === c.value;
    case 'recentResult': {
      const last = p.career.lastMatch;
      return (
        last !== null &&
        c.results.includes(last.outcome) &&
        diffDays(last.date, world.date) <= c.withinDays &&
        (c.attended === undefined || last.attended === c.attended) &&
        (c.home === undefined || last.home === c.home)
      );
    }
    case 'flag': {
      const v = world.flags[c.key];
      if (c.set !== undefined && (v !== undefined) !== c.set) return false;
      if (c.min === undefined && c.max === undefined) return true;
      return inRange(v ?? 0, c.min, c.max);
    }
    case 'ideology':
      return (
        (c.axes === undefined || c.axes.includes(p.ideology.axis)) &&
        inRange(p.ideology.intensity, c.minIntensity, c.maxIntensity)
      );
    case 'occupation':
      return c.kinds.includes(p.job.kind);
    case 'recentAbsence':
      return p.job.lastAbsenceOn !== undefined && diffDays(p.job.lastAbsenceOn, world.date) <= c.withinDays;
    case 'gender':
      return p.gender === c.value;
    case 'partner':
      return partnerCondition(world, c);
    case 'event': {
      const h = world.events.history[c.id];
      const fired =
        h !== undefined && inRange(diffDays(h.lastFired, world.date), c.minDays, c.withinDays);
      return fired === c.fired;
    }
    case 'past':
      return pastEpisode(world, data, c) !== null;
    case 'tenure':
      return yearsHeld(world, data, c) >= c.minYears;
    case 'seasonTicket':
      return (p.career.seasonTicketSeason === world.season) === c.value;
    case 'injured':
      return isInjured(p, world.date) === c.value;
    case 'item': {
      const g = affiliatedGroup(world);
      return inRange(g ? stockOf(g, c.itemType, c.storage) : 0, c.min, c.max);
    }
    case 'daspo':
      if (hasActiveDaspo(p, world.date) !== c.value) return false;
      return c.reporting === undefined || (p.status.daspo?.reporting ?? false) === c.reporting;
    case 'rivalry': {
      const us = world.followedClubId;
      const other =
        c.with === 'friend'
          ? (scope.clubs?.friend ?? closestFriend(world, us))
          : (scope.clubs?.opponent ?? resolveOpponent(world, data, 'auto'));
      if (!other) return false;
      const { type, value } = getRivalry(world, data, us, other);
      return c.types.includes(type) && inRange(value, c.min, c.max);
    }
    case 'curvaGroup': {
      // The group the texts name, bound by prepareEvent (or by the event that led here).
      const groups = scope.groups ?? pickCurvaGroups(world, data, c.pick);
      const active = followedGroups(world);
      const other = active.find((g) => g.id === groups?.other);
      const ours = active.find((g) => g.id === affiliatedGroup(world)?.id);
      if (!other || !ours || (c.pick === 'pair' && !active.some((g) => g.id === groups?.third))) return false;
      if (other.baseMembers < (c.minPeople ?? 0)) return false;
      return inRange(Math.abs(ours.stats.respect - other.stats.respect), undefined, c.maxGap);
    }
    case 'honour': {
      const ours = affiliatedGroup(world);
      return ours !== null && inRange(honourOf(data, ours), c.min, c.max);
    }
    case 'honourReason':
      return recentDeed(world, affiliatedGroup(world), c.kinds, c.withinDays) !== null;
    case 'solidarity': {
      const ours = affiliatedGroup(world);
      return ours !== null && solidarityOpen(world, data, ours);
    }
    case 'dealings':
      return dealingsCondition(world, data, affiliatedGroup(world), c);
    case 'solidarityDone': {
      const ours = affiliatedGroup(world);
      return ours !== null && solidarityDone(world, ours, c);
    }
    case 'movement':
    case 'movementOver':
      return movementCondition(world, data, c);
    case 'truce':
      return truceCondition(world, c, c.with === 'match' ? (scope.clubs?.opponent ?? resolveOpponent(world, data, 'auto')) : null);
    case 'hegemony': {
      const ours = affiliatedGroup(world)?.id;
      return (ours !== undefined && world.fanbases[world.followedClubId]?.hegemonGroupId === ours) === c.value;
    }
    case 'pezza':
      return affiliatedGroup(world)?.historicBanner.state === c.state;
    case 'hq':
      return hqCondition(world, data, affiliatedGroup(world), c, scope.place);
    case 'equipment':
      return equipmentCondition(ctx, affiliatedGroup(world), c);
    case 'merch':
      return merchCondition(ctx, affiliatedGroup(world), c);
    case 'accounts':
      return accountsCondition(ctx, affiliatedGroup(world), c);
    case 'fundraiser':
      return fundraiserCondition(world, affiliatedGroup(world), c);
    case 'clubRelation':
    case 'clubAffairs':
    case 'sectorClosed':
      return clubCondition(world, data, c);
    case 'measure':
    case 'guests':
      return politicsCondition(ctx, c);
    case 'media':
      return mediaCondition(world, data, c);
    case 'trial':
    case 'judges':
    case 'banned':
      return lawCondition(world, data, c, scope.actors);
    case 'goesToMatch':
      return goesToday(world, data) === c.value;
    case 'activityToday':
      if (c.activity === 'hub') return p.career.hubVisits.lastOn === world.date;
      if (c.activity === 'clash') return world.clashes.history.some((r) => r.date === world.date && r.protagonist !== null);
      return p.career.lastMatch?.date === world.date && p.career.lastMatch.attended;
    case 'weather':
      return weatherCondition(world, data, c);
    case 'fare':
      return p.personalMoney >= Number(scope.params.fare ?? 0);
    case 'chance':
      return ctx.rng.chance(c.p);
    case 'any':
      return c.conditions.some((sub) => evaluateCondition(ctx, sub, scope));
    case 'not':
      return !evaluateCondition(ctx, c.condition, scope);
  }
}

/** AND of all conditions, short-circuit in array order. */
export function conditionsHold(
  ctx: SimContext,
  conditions: readonly Condition[],
  scope: EffectScope,
): boolean {
  for (const c of conditions) if (!evaluateCondition(ctx, c, scope)) return false;
  return true;
}
