/**
 * Effect execution (schemas/events.ts Effect), shared by events and tasks.
 * `scope` gives the bound actors and the text params of the source.
 * RNG draws happen in effect order (random, check, chained events...).
 */
import { moveCash } from '@/sim/economy/ledger';
import { give } from '@/sim/economy/giving';
import { movePurse } from '@/sim/economy/purse';
import { addDays, diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import { newId } from '@/core/world';
import type { Effect } from '@/data/schemas/events';
import { payAhead, payInFull } from '@/sim/career/attendance';
import { injureProtagonist, tellInjury, UNKNOWN_CAUSE } from '@/sim/career/condition';
import { applyPartnerEffect, changeSatisfaction } from '@/sim/career/partner';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { assignTask } from '@/sim/career/tasks';
import { clamp, round1 } from '@/sim/football/math';
import { shiftIdeology } from '@/sim/ideology/shift';
import { pushNews } from '@/sim/media/news';
import { practice, readAttribute, writeAttribute } from '@/sim/members/growth';
import { affiliatedGroup, matchOfEffect, nextMatch, peopleNamed, resolveOpponent, todaysMatch } from './context';
import { applyClubEffect } from '@/sim/club/eventEffects';
import { applyMediaEffect } from '@/sim/media/eventEffects';
import { applyMovementEffect } from '@/sim/movement/events';
import { applyCurvaEffect } from '@/sim/curva/eventEffects';
import { answerMerge } from '@/sim/curva/lifecycle';
import { answerCommonVote } from '@/sim/curva/table';
import { openClash } from '@/sim/clashes/open';
import { applyAccountsEffect } from '@/sim/economy/accountsEvents';
import { applyDealings } from '@/sim/economy/dealingsMoves';
import { applyMerchEffect } from '@/sim/economy/merchEvents';
import { buyMissing } from '@/sim/group/equipmentEvents';
import { takeOffer } from '@/sim/group/hqEvents';
import { changeHonour } from '@/sim/group/honour';
import { addItems, removeItems } from '@/sim/group/inventory';
import { helpOut, letItPass } from '@/sim/group/solidarity';
import { announcedSplit } from '@/sim/group/split';
import { applyLawEffect } from '@/sim/law/eventEffects';
import { searchHome } from '@/sim/law/homeSearch';
import { assignDaspo } from '@/sim/law/justice';
import { answerAllyCall } from '@/sim/rivals/allyCall';
import { answerTieVote } from '@/sim/rivals/diplomacy';
import { changeRivalry, closestFriend, strongestRival } from '@/sim/rivals/relations';
import { answerTruce, breakTruce, offerTruce } from '@/sim/rivals/truces';
import { getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { rollCheck } from './checks';
import { fireChainedEvent } from './engine';
import type { EffectScope } from './types';

/** Max nesting of chained events fired in the same step (protects against content loops). */
export const MAX_CHAIN_DEPTH = 5;

function target(ctx: SimContext, scope: EffectScope, name?: string): Member | null {
  if (!name || name === 'protagonist') return getProtagonist(ctx.world);
  const id = scope.actors[name];
  return id ? (ctx.world.members[id] ?? null) : null;
}

/** Opponent fanbase of an M5 effect: the match opponent (default) or the worst rival. */
function effectOpponent(ctx: SimContext, which: 'match' | 'rival' | undefined): string | null {
  if (which === 'rival') return strongestRival(ctx.world, ctx.world.followedClubId);
  return resolveOpponent(ctx.world, ctx.data, 'auto');
}

/** Fanbase of a rivalry effect: the one the texts named when known, else today's. */
function rivalryClub(ctx: SimContext, which: 'match' | 'rival' | 'friend' | undefined, scope: EffectScope): string | null {
  if (which === 'friend') return scope.clubs?.friend ?? closestFriend(ctx.world, ctx.world.followedClubId);
  if (which === 'rival') return effectOpponent(ctx, which);
  return scope.clubs?.opponent ?? effectOpponent(ctx, which);
}

/** Schedules effects to run on date + days (onDayStart of the events system). */
export function scheduleEffects(ctx: SimContext, days: number, effects: Effect[], scope: EffectScope): void {
  const list = ctx.world.events.scheduled;
  const entry = {
    id: newId(ctx.world, 'sch'),
    runOn: addDays(ctx.world.date, days),
    effects: structuredClone(effects),
    scope: structuredClone(scope),
  };
  const i = list.findIndex((s) => s.runOn > entry.runOn);
  if (i < 0) list.push(entry);
  else list.splice(i, 0, entry);
}

export function applyEffects(
  ctx: SimContext,
  effects: readonly Effect[],
  scope: EffectScope,
  depth = 0,
): void {
  for (const e of effects) applyEffect(ctx, e, scope, depth);
}

export function applyEffect(ctx: SimContext, e: Effect, scope: EffectScope, depth = 0): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  switch (e.type) {
    case 'attribute': {
      const m = target(ctx, scope, e.target);
      if (m) writeAttribute(m, e.key, readAttribute(m, e.key) + e.delta);
      return;
    }
    case 'stat': {
      const m = target(ctx, scope, e.target);
      if (!m) return;
      if (e.key === 'partnerSatisfaction') {
        if (m.id === p.id) changeSatisfaction(p, e.delta);
      } else if (e.key === 'familyPressure') {
        if (m.id === p.id) p.personalLife.familyPressure = round1(clamp(p.personalLife.familyPressure + e.delta, 0, 100));
      } else if (e.key === 'jobStanding') {
        if (m.id === p.id) p.job.standing = round1(clamp(p.job.standing + e.delta, 0, 100));
      } else {
        m.status[e.key] = round1(clamp(m.status[e.key] + e.delta, 0, 100));
      }
      return;
    }
    case 'money': {
      // A cost takes at most what is in the pocket: events never create debts.
      movePurse(world, data, e.delta < 0 ? 'eventsOut' : 'eventsIn', e.delta);
      return;
    }
    case 'treasury': {
      // The protagonist's (affiliated) group cash (Group.treasury, M3).
      const group = affiliatedGroup(world);
      if (group) moveCash(world, data, group, e.delta < 0 ? 'eventsOut' : 'eventsIn', e.delta);
      return;
    }
    case 'give':
      give(world, data, e.to, e.amount);
      return;
    case 'relation': {
      const id = scope.actors[e.actor];
      if (id) changeRelation(world, p.id, id, e.delta);
      return;
    }
    case 'flag':
      if (e.op === 'clear') delete world.flags[e.key];
      else if (e.op === 'set') world.flags[e.key] = e.value ?? 1;
      else world.flags[e.key] = (world.flags[e.key] ?? 0) + (e.value ?? 1);
      return;
    case 'news': {
      const item = pushNews(ctx, {
        key: e.key,
        params: scope.params,
        scope: e.scope ?? 'local',
        important: e.important ?? false,
      });
      if (e.toInbox) {
        pushMessage(ctx, {
          kind: 'news',
          titleKey: item.titleKey,
          bodyKey: item.bodyKey,
          params: scope.params,
          people: peopleNamed(world, scope),
          important: item.important,
        });
      }
      return;
    }
    case 'message':
      pushMessage(ctx, {
        kind: e.kind ?? 'info',
        titleKey: resolveText(ctx, `${e.key}.title`),
        bodyKey: resolveText(ctx, `${e.key}.body`),
        params: scope.params,
        people: peopleNamed(world, scope),
        important: e.important ?? false,
      });
      return;
    case 'chain':
      if (e.delayDays && e.delayDays > 0)
        scheduleEffects(ctx, e.delayDays, [{ type: 'chain', eventId: e.eventId, ...(e.otherwise && { otherwise: e.otherwise }) }], scope);
      else if (depth < MAX_CHAIN_DEPTH && !fireChainedEvent(ctx, e.eventId, scope, depth + 1) && e.otherwise)
        applyEffects(ctx, e.otherwise, scope, depth + 1);
      return;
    case 'delay':
      scheduleEffects(ctx, e.days, e.effects, scope);
      return;
    case 'motionPush':
      if (p.career.motion) p.career.motion.push += e.delta;
      return;
    case 'split': {
      const founderId = scope.actors[e.actor];
      if (!founderId) return;
      const next = e.now ? null : nextMatch(world, data);
      if (next) {
        scheduleEffects(ctx, diffDays(world.date, next.date) + 1, [{ ...e, now: true }], scope);
        return;
      }
      const staying = Object.values(scope.actors).filter((id) => id !== founderId);
      if (announcedSplit(ctx, founderId, { join: e.join ?? false, staying }))
        applyEffects(ctx, e.after ?? [], scope, depth);
      return;
    }
    case 'random': {
      const outcome = ctx.rng.weighted(e.outcomes, (o) => o.weight);
      applyEffects(ctx, outcome.effects, scope, depth);
      return;
    }
    case 'check': {
      const m = target(ctx, scope, e.target);
      if (!m) return;
      const { success } = rollCheck(ctx, m, e);
      applyEffects(ctx, success ? e.success : e.failure, scope, depth);
      return;
    }
    case 'injury': {
      const cause = { key: e.cause ?? UNKNOWN_CAUSE };
      injureProtagonist(world, ctx.data, e.days, cause);
      tellInjury(ctx, cause);
      return;
    }
    case 'task':
      assignTask(ctx, e.taskId, { force: true, inherited: scope.actors });
      return;
    case 'role':
      grantProtagonistRole(ctx, e.role);
      return;
    case 'practice':
      practice(data, p, e.key, e.amount);
      return;
    case 'ideology':
      shiftIdeology(data, p, e.shift ?? 0, e.intensity ?? 0);
      return;
    case 'item': {
      const group = affiliatedGroup(world);
      if (!group) return;
      if (e.delta > 0) addItems(data, group, e.itemType, e.delta, e.storage);
      else {
        let left = -e.delta;
        for (const item of group.inventory.filter((i) => i.type === e.itemType && (!e.storage || i.storage === e.storage)))
          if (left > 0) left -= removeItems(group, item.id, left);
      }
      return;
    }
    case 'clash': {
      const opponent = effectOpponent(ctx, e.opponent);
      if (!opponent) return;
      openClash(ctx, {
        place: e.place,
        opponentClubId: opponent,
        matchId: todaysMatch(world, data)?.matchId ?? null,
        ...(e.escort !== undefined ? { escort: e.escort } : {}),
        ...(e.ambushed !== undefined ? { ambushed: e.ambushed } : {}),
        ...(e.canAmbush !== undefined ? { canAmbush: e.canAmbush } : {}),
        ...(e.pezzaPresent !== undefined ? { pezzaPresent: e.pezzaPresent } : {}),
      });
      return;
    }
    case 'daspo':
      assignDaspo(
        ctx,
        p.id,
        {
          gravity: e.gravity ?? 0.5,
          ...(e.months !== undefined ? { months: e.months } : {}),
          ...(e.reporting !== undefined ? { reporting: e.reporting } : {}),
        },
        () => ctx.rng.float(),
      );
      return;
    case 'rivalry': {
      const opponent = rivalryClub(ctx, e.opponent, scope);
      if (opponent) changeRivalry(world, data, world.followedClubId, opponent, e.kind, e.scale ?? 1);
      return;
    }
    case 'tieVote':
      answerTieVote(ctx, e.vote);
      return;
    case 'honour': {
      const group = affiliatedGroup(world);
      if (group) changeHonour(world, data, group, e.kind, { scale: e.scale ?? 1, ...(scope.clubs?.opponent && { clubId: scope.clubs.opponent }) });
      return;
    }
    case 'solidarity': {
      const group = affiliatedGroup(world);
      if (!group) return;
      if (e.means === 'none') letItPass(ctx, group);
      else helpOut(ctx, group, { ...e, means: e.means });
      return;
    }
    case 'dealings': {
      const group = affiliatedGroup(world);
      if (group) applyDealings(ctx, group, e, scope.params);
      return;
    }
    case 'allyCall':
      answerAllyCall(ctx, e.answer);
      return;
    case 'movement':
      applyMovementEffect(ctx, e);
      return;
    case 'truce':
      if (e.op === 'offer') offerTruce(ctx, scope.clubs?.opponent ?? effectOpponent(ctx, undefined));
      else if (e.op === 'break') breakTruce(ctx);
      else answerTruce(ctx, e.op === 'accept');
      return;
    case 'curvaRelation':
    case 'groupRespect':
    case 'curvaPeople':
      applyCurvaEffect(world, data, e, scope.groups);
      return;
    case 'curvaVote':
      answerCommonVote(ctx, e.vote);
      return;
    case 'clubRelation':
    case 'clubPressure':
    case 'clubAgreement':
    case 'closureChoice':
    case 'closureAttend':
    case 'campaignVote':
      applyClubEffect(ctx, e);
      return;
    case 'groupImage':
    case 'followers':
    case 'mediaCrisis':
      applyMediaEffect(ctx, e);
      return;
    case 'trialOdds':
    case 'legalFund':
    case 'informer':
    case 'bannedGesture':
      applyLawEffect(ctx, e, scope.actors);
      return;
    case 'homeSearch':
      applyEffects(ctx, searchHome(ctx, e.factor) ? e.found : e.clean, scope, depth);
      return;
    case 'curvaMerge':
      answerMerge(ctx, e.accept);
      return;
    case 'hqMove': {
      const group = affiliatedGroup(world);
      if (group) takeOffer(ctx, group, scope.place);
      return;
    }
    case 'buyEquipment': {
      const group = affiliatedGroup(world);
      if (group) buyMissing(ctx, group, e.collected);
      return;
    }
    case 'accounts': {
      const group = affiliatedGroup(world);
      if (group) applyAccountsEffect(ctx, group, e);
      return;
    }
    case 'orderMerch':
    case 'sellMerch':
    case 'loseMerch':
    case 'merchAppetite':
    case 'partyTurnout': {
      const group = affiliatedGroup(world);
      if (group) applyMerchEffect(ctx, group, e);
      return;
    }
    case 'partner':
      applyPartnerEffect(world, data, e, scope.strangers);
      return;
    case 'skipMatch':
    case 'attendMatch': {
      const next = matchOfEffect(world, data, e);
      if (!next) return;
      p.career.matchPlan[next.matchId] = e.type === 'attendMatch';
      if (e.type !== 'attendMatch' || !e.price) return;
      if (e.price === 'fare') payInFull(world, data, next.matchId, Number(scope.params.fare ?? 0));
      else payAhead(world, data, next.matchId, e.price);
      return;
    }
  }
}
