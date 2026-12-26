/**
 * The name a check has given and what is done with it (CHECK in the header of
 * src/data/schemas/justiceBalance.ts). Until the truth comes out no message tells a right name from a wrong one.
 *
 *   giveName(ctx, group, id, clues)       a decision of the protagonist (events law-suspect-*), or the NPC's
 *   answerSuspect(ctx, op, memberId)      effect `informer`
 *   settleFed / settleTruth               day start
 *   clearSuspect(world)                   nobody has to decide any more
 */
import { addDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import { Rng } from '@/core/rng';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import { ROLE } from '@/data/schemas/content';
import type { Clues, InformerOp } from '@/data/schemas/justiceBalance';
import { expelMember, expulsionVote } from '@/sim/career/discipline';
import { triggerEvent, withdrawDecision } from '@/sim/events/engine';
import { lot } from '@/sim/football/math';
import { removeMemberFromGroup } from '@/sim/group/membership';
import { groupLeaderId, protagonistLeads } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { nudge } from '@/sim/media/state';
import { fullName, getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { shakeGroup } from './check';
import { stopInformer } from './informer';
import { lawNews, tellGroup } from './messages';
import type { Suspect } from './types';
import { judgedGroup, protagonistJudges } from './who';

const eventOf = (clues: Clues): string => `law-suspect-${clues}`;

function dropSuspicion(ctx: SimContext): void {
  const { security } = ctx.world.law;
  security.suspicion = Math.max(0, security.suspicion - ctx.data.balance.justice.check.dropped);
}

/** Known for sure: nothing left to suspect. */
function solved(ctx: SimContext, memberId: string, by: 'protagonist' | 'npc'): void {
  stopInformer(ctx.world);
  ctx.world.law.security.suspicion = 0;
  ctx.bus.emit('law:informerFound', { memberId, by });
}

/** He is out because of what he did or was thought to do: the test with the false news is over, told elsewhere. */
function stopFeeding(world: World, memberId: string): void {
  const { security } = world.law;
  if (security.fed?.memberId === memberId) security.fed = null;
}

export function giveName(ctx: SimContext, group: Group, memberId: string, clues: Clues): void {
  const { world, data } = ctx;
  const { security } = world.law;
  if (protagonistJudges(world, data, group)) {
    security.suspect = { memberId, clues };
    if (triggerEvent(ctx, eventOf(clues), { force: true, actors: { suspect: memberId } })) return;
    security.suspect = null;
  } else if (security.informer?.memberId === memberId) {
    const member = world.members[memberId];
    solved(ctx, memberId, 'npc');
    stopFeeding(world, memberId);
    expelMember(ctx, memberId);
    nudge(group, data.balance.justice.check.gain);
    tellGroup(ctx, group, 'informerFound', { member });
    lawNews(ctx, group, 'informer');
    return;
  }
  dropSuspicion(ctx);
  tellGroup(ctx, group, 'checkNothing');
}

export function suspectWaits(world: World, { memberId, clues }: Suspect): boolean {
  return world.events.pending.some(
    (d) => d.eventId === eventOf(clues) && d.scope.actors.suspect === memberId,
  );
}

export function clearSuspect(world: World): void {
  const { security } = world.law;
  if (!security.suspect) return;
  withdrawDecision(world, eventOf(security.suspect.clues));
  security.suspect = null;
}

/** The board votes with its own luck: the engine RNG does not move. */
function boardExpels(ctx: SimContext, memberId: string, clues: Clues): boolean {
  const { seed, date } = ctx.world;
  const rng = Rng.fromSeed(lot(seed, date, lotKey('law', 'boardVote'), memberId) * 2 ** 32);
  return expulsionVote({ ...ctx, rng }, memberId, ctx.data.balance.justice.check.misconduct[clues]).expelled;
}

function expel(ctx: SimContext, group: Group, m: Member, clues: Clues): void {
  const { world, data } = ctx;
  const cfg = data.balance.justice.check;
  const alone =
    protagonistLeads(world, data, group.id) || getProtagonist(world).roles.includes(ROLE.viceLeader);
  if (!alone && !boardExpels(ctx, m.id, clues)) {
    tellGroup(ctx, group, 'suspectKept', { member: m });
    return;
  }
  const { security } = world.law;
  const guilty = security.informer?.memberId === m.id;
  const { min, max } = cfg.truthDays;
  const u = lot(world.seed, world.date, lotKey('law', 'truthDay'), m.id);
  const on = addDays(world.date, min + Math.floor(u * (max - min + 1)));
  if (guilty) stopInformer(world);
  stopFeeding(world, m.id);
  expelMember(ctx, m.id);
  shakeGroup(world, group, cfg.loss);
  security.expelled.push({ memberId: m.id, name: fullName(m), guilty, on });
  tellGroup(ctx, group, 'suspectExpelled', { member: m });
  lawNews(ctx, group, 'informer');
}

function confront(ctx: SimContext, group: Group, m: Member): void {
  const { world, data } = ctx;
  const cfg = data.balance.justice.check.confront;
  const { composure, charisma } = getProtagonist(world).attributes;
  const chance = cfg.base + (cfg.skill * (composure + charisma - 20)) / 20;
  const guilty = world.law.security.informer?.memberId === m.id;
  if (guilty && lot(world.seed, world.date, lotKey('law', 'confess'), m.id) < chance) {
    solved(ctx, m.id, 'protagonist');
    stopFeeding(world, m.id);
    removeMemberFromGroup(ctx, m.id, 'quit');
    tellGroup(ctx, group, 'confessed', { member: m });
    return;
  }
  changeRelation(world, world.protagonistId, m.id, -cfg.wrong);
  tellGroup(ctx, group, 'denied', { member: m });
}

export function answerSuspect(ctx: SimContext, op: InformerOp, memberId: string | undefined): void {
  const { world, data } = ctx;
  const { security } = world.law;
  const { suspect } = security;
  if (!suspect || suspect.memberId !== memberId) return;
  security.suspect = null;
  const group = judgedGroup(world, data);
  const m = world.members[memberId];
  if (typeof group === 'string' || !m || m.groupId !== group.id || groupLeaderId(group) === m.id) return;
  switch (op) {
    case 'expel':
      return expel(ctx, group, m, suspect.clues);
    case 'confront':
      return confront(ctx, group, m);
    case 'feed': {
      const until = addDays(world.date, data.balance.justice.informer.feedDays);
      security.fed = { memberId, name: fullName(m), until };
      return tellGroup(ctx, group, 'fedStarted', { member: m });
    }
    case 'drop':
      return dropSuspicion(ctx);
  }
}

/** The questura has believed him long enough, or he had nothing to do with it. */
export function settleFed(ctx: SimContext, group: Group): void {
  const { world } = ctx;
  const { security } = world.law;
  const { fed, informer } = security;
  if (!fed || fed.until > world.date) return;
  security.fed = null;
  const right = informer?.memberId === fed.memberId;
  if (right) solved(ctx, fed.memberId, 'protagonist');
  tellGroup(ctx, group, right ? 'fedRight' : 'fedWrong', { member: world.members[fed.memberId] });
}

/** Some time after an expulsion everybody knows whether it was him. */
export function settleTruth(ctx: SimContext, group: Group): void {
  const { world, data } = ctx;
  const cfg = data.balance.justice.check;
  const { security } = world.law;
  for (const e of security.expelled.filter((x) => x.on <= world.date)) {
    security.expelled = security.expelled.filter((x) => x !== e);
    if (e.guilty) solved(ctx, e.memberId, 'protagonist');
    nudge(group, e.guilty ? cfg.gain : cfg.truth);
    tellGroup(ctx, group, e.guilty ? 'proved' : 'truth', { member: world.members[e.memberId] });
  }
}
