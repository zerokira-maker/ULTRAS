/**
 * How a story ends and what it leaves: always through functions that exist, never a role.
 *
 *   applyEffects(ctx, fx)          respect, honour of his group, attention, own money
 *   conclude(ctx, def, run, ...)   the record, the message, the effects of the outcome, the pull, and what only that story does
 *   close(ctx, run, outcome)       refused or dropped: the record alone
 *
 * By story: old-band won, a new group in the curva (full: its people join his). their-banner, the tie with the other
 * fanbase; rout: their pezza has burned, with the rules of every pezza. bulldozers lost: Campo Nord is gone.
 * their-ground: the people gathered are already in the plan of the trip (relief.ts gatheredFor).
 * Only here the engine RNG and newId are used, by the people of the new group and the record of the pezza.
 */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { VenturesBalance } from '@/data/schemas/balance';
import type { VentureDef, VentureOutcome } from '@/data/schemas/ventures';
import { setFire } from '@/sim/banners/burn';
import { recordTheft } from '@/sim/banners/store';
import { bornGroup } from '@/sim/curva/lifecycle';
import { followedGroups } from '@/sim/curva/queries';
import { movePurse } from '@/sim/economy/purse';
import { clamp, round1 } from '@/sim/football/math';
import { changeHonour } from '@/sim/group/honour';
import { addMemberHeat } from '@/sim/law/heat';
import { getProtagonist } from '@/sim/members/people';
import { changeRivalry, getRivalry, recordEpisode, twinnedClubs } from '@/sim/rivals/relations';
import { hisGroup, ventureParams } from './rules';
import type { VentureRecord, VentureRun } from './types';

type Fx = VenturesBalance['refuse'];

export function applyEffects(ctx: SimContext, fx: Fx): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  if (fx.respect) p.status.respect = round1(clamp(p.status.respect + fx.respect, 0, 100));
  if (fx.heat) addMemberHeat(p, fx.heat);
  if (fx.money) movePurse(world, data, fx.money > 0 ? 'eventsIn' : 'eventsOut', fx.money);
  const group = fx.honour ? hisGroup(world) : null;
  if (!group || !fx.honour) return;
  const kind = fx.honour > 0 ? 'wordKept' : 'wordBroken';
  changeHonour(world, data, group, kind, { scale: fx.honour / data.balance.honour.deeds[kind], quiet: true });
}

export function close(ctx: SimContext, run: VentureRun, outcome: VentureRecord['outcome']): void {
  const state = ctx.world.ventures!;
  state.active = null;
  state.done.push({
    id: run.id,
    on: ctx.world.date,
    outcome,
    truth: outcome === 'refused' || outcome === 'dropped' ? null : run.truth,
    rivalId: run.rivalId,
    ...(run.rivalGroup !== undefined && { rivalGroup: run.rivalGroup }),
    ...(run.goal > 0 && { goal: run.goal }),
  });
}

/** More people at the door, for good; only so many in a season. */
function addPull(ctx: SimContext, outcome: 'triumph' | 'costly'): void {
  const state = ctx.world.ventures!;
  const cfg = ctx.data.balance.ventures.pull;
  const { season } = ctx.world;
  const already = state.pullSeason?.season === season ? state.pullSeason.gained : 0;
  const more = Math.max(0, Math.min(cfg[outcome], cfg.cap - already));
  state.pull = (state.pull ?? 0) + more;
  state.pullSeason = { season, gained: already + more };
}

function newFriends(ctx: SimContext): void {
  const { world, data } = ctx;
  if (followedGroups(world).length < data.balance.curva.lifecycle.maxGroups) bornGroup(ctx);
  else {
    const group = hisGroup(world);
    if (group) group.baseMembers += data.balance.ventures.joiners;
  }
}

function tieWith(ctx: SimContext, clubId: string, outcome: VentureOutcome): void {
  const { world, data } = ctx;
  const us = world.followedClubId;
  if (outcome === 'costly') changeRivalry(world, data, us, clubId, 'solidarity');
  else if (outcome === 'saved') changeRivalry(world, data, us, clubId, 'favour');
  else if (outcome === 'triumph') {
    const { typeValues, twinning } = data.balance.rivals;
    if (getRivalry(world, data, us, clubId).type === 'twinned') return;
    // No room for another twin: friends, the best there can be.
    const full = twinnedClubs(world, us).length >= twinning.maxOwn;
    const value = full ? typeValues.friendly : typeValues.twinned;
    recordEpisode(world, data, us, clubId, full ? 'solidarity' : 'pact', value, value);
  } else {
    changeRivalry(world, data, us, clubId, 'bannerStolen');
    const fb = world.fanbases[clubId];
    const victim = fb?.aggregateGroups.find((g) => g.id === fb.hegemonGroupId) ?? fb?.aggregateGroups[0];
    const ours = hisGroup(world);
    if (!victim || !ours) {
      changeRivalry(world, data, us, clubId, 'bannerBurned');
      return;
    }
    victim.bannerHeld = false;
    const theft = recordTheft(world, data, {
      byClubId: us,
      byGroupId: ours.id,
      byName: ours.name,
      fromClubId: clubId,
      fromGroupId: victim.id,
      fromName: victim.name,
      burnedOn: null,
    });
    setFire(ctx, theft);
  }
}

/** `late`: it ended by itself, Continue stops on it. */
export function conclude(ctx: SimContext, def: VentureDef, run: VentureRun, outcome: VentureOutcome, late: boolean): void {
  const { world, data } = ctx;
  const won = outcome === 'triumph' || outcome === 'costly';
  const params = ventureParams(world, data, run);
  close(ctx, run, outcome);
  applyEffects(ctx, data.balance.ventures.outcomes[outcome]);
  if (won) addPull(ctx, outcome);
  if (def.id === 'old-band' && won) newFriends(ctx);
  if (def.id === 'their-banner' && run.rivalId) tieWith(ctx, run.rivalId, outcome);
  if (def.id === 'bulldozers' && !won) world.ventures!.lostGround = world.date;
  pushMessage(ctx, { id: `ventures-${def.id}-end`, kind: 'info', titleKey: `venture.${def.id}.title`, bodyKey: `venture.${def.id}.outcomes.${outcome}`, params, important: late });
}
