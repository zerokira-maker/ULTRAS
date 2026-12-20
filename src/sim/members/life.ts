/**
 * NPC life (sez. 10 "dinamica"): life events, availability, attachment, departures,
 * retirement and historic figures. The protagonist is never touched here (his
 * private life is PersonalLife, driven by events and sim/career/job.ts).
 *
 * Monthly (monthlyLife, per NPC of an active group):
 *   1. life events in LIFE_EVENT_KINDS order (balance members.life.events):
 *      eligible by age and state, p = chancePerMonth; effects on availability (via
 *      availabilityCap), morale, attachment; then the member quits with leaveChance.
 *   2. availability moves towards availabilityCap (drops at once, recovers by
 *      availabilityRecoveryPerMonth).
 *   3. attachment recovers towards attachment.target; below leaveBelow the member
 *      quits with leaveChancePerMonth.
 * Season end (seasonDepartures, called by the group system in June):
 *   retirement p = baseChance + chancePerYear * (age - fromAge) -> historic figure or leaves;
 *   historic figures fade from fadeFromAge (fadeChance); abandonment
 *   p = baseChance + lowMorale + lowAttachment terms.
 * Emits 'members:lifeEvent' and, through removeMemberFromGroup, 'members:left'.
 */
import { addDays } from '@/core/date';
import type { SimContext } from '@/core/system';
import type { GameData } from '@/data/loader';
import { LIFE_EVENT_KINDS, type LifeEventKind } from '@/data/schemas/people';
import { clamp, round1 } from '@/sim/football/math';
import { removeMemberFromGroup } from '@/sim/group/membership';
import { groupMembers } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { removeRole } from '@/sim/career/roles';
import type { Member } from './types';

/** Long-term availability ceiling from the member's life state (illness included while ill). */
export function availabilityCap(data: GameData, m: Member, date: string): number {
  const ev = data.balance.members.life.events;
  let cap = 100;
  if (m.life.workAway) cap += ev.workAway.availability;
  if (m.life.married) cap += ev.marriage.availability;
  cap += m.life.children * ev.child.availability;
  if (m.life.illUntil !== null && m.life.illUntil >= date) cap += ev.illness.availability;
  return clamp(cap, 5, 100);
}

function eligible(kind: LifeEventKind, m: Member, date: string): boolean {
  switch (kind) {
    case 'workAway':
      return !m.life.workAway;
    case 'marriage':
      return !m.life.married;
    case 'child':
      return true;
    case 'illness':
      return m.life.illUntil === null || m.life.illUntil < date;
  }
}

function applyLifeEvent(ctx: SimContext, m: Member, kind: LifeEventKind): void {
  const cfg = ctx.data.balance.members.life.events[kind];
  switch (kind) {
    case 'workAway':
      m.life.workAway = true;
      break;
    case 'marriage':
      m.life.married = true;
      break;
    case 'child':
      m.life.children += 1;
      break;
    case 'illness': {
      const d = cfg.durationDays ?? { min: 30, max: 30 };
      m.life.illUntil = addDays(ctx.world.date, ctx.rng.int(Math.round(d.min), Math.round(d.max)));
      break;
    }
  }
  m.status.morale = round1(clamp(m.status.morale + cfg.morale, 0, 100));
  m.status.attachment = round1(clamp(m.status.attachment + cfg.attachment, 0, 100));
  ctx.bus.emit('members:lifeEvent', { memberId: m.id, kind });
}

export function monthlyLife(ctx: SimContext, group: Group): void {
  const { world, data, rng } = ctx;
  const cfg = data.balance.members;
  for (const m of groupMembers(world, group)) {
    if (m.id === world.protagonistId) continue;
    let left = false;
    for (const kind of LIFE_EVENT_KINDS) {
      const ev = cfg.life.events[kind];
      if (m.age < ev.age.min || m.age > ev.age.max || !eligible(kind, m, world.date)) continue;
      if (!rng.chance(ev.chancePerMonth)) continue;
      applyLifeEvent(ctx, m, kind);
      if (rng.chance(ev.leaveChance)) {
        removeMemberFromGroup(ctx, m.id, 'lifeEvent');
        left = true;
        break;
      }
    }
    if (left) continue;
    const cap = availabilityCap(data, m, world.date);
    m.status.availability = round1(
      m.status.availability > cap
        ? cap
        : Math.min(cap, m.status.availability + cfg.life.availabilityRecoveryPerMonth),
    );
    const a = cfg.attachment;
    if (m.status.attachment < a.target)
      m.status.attachment = round1(Math.min(a.target, m.status.attachment + a.recoveryPerMonth));
    if (m.status.attachment < a.leaveBelow && rng.chance(a.leaveChancePerMonth))
      removeMemberFromGroup(ctx, m.id, 'quit');
  }
}

/** Turns a member into a historic figure: roles dropped, stays in the group. */
export function makeHistoric(ctx: SimContext, m: Member): void {
  for (const r of [...m.roles]) removeRole(ctx.world, ctx.data, m.id, r);
  m.historic = true;
  ctx.bus.emit('members:retired', { memberId: m.id, historic: true });
}

/** June: retirements, historic figures fading out, abandonments. */
export function seasonDepartures(ctx: SimContext, group: Group): void {
  const { world, data, rng } = ctx;
  const ret = data.balance.members.retirement;
  const ab = data.balance.members.abandonment;
  for (const m of groupMembers(world, group)) {
    if (m.id === world.protagonistId) continue;
    if (m.historic) {
      if (m.age >= ret.fadeFromAge && rng.chance(ret.fadeChance)) removeMemberFromGroup(ctx, m.id, 'faded');
      continue;
    }
    if (m.age >= ret.fromAge && rng.chance(ret.baseChance + ret.chancePerYear * (m.age - ret.fromAge))) {
      if (m.status.respect >= ret.historic.minRespect && m.yearsInGroup >= ret.historic.minYears)
        makeHistoric(ctx, m);
      else {
        ctx.bus.emit('members:retired', { memberId: m.id, historic: false });
        removeMemberFromGroup(ctx, m.id, 'retired');
      }
      continue;
    }
    let p = ab.baseChance;
    if (m.status.morale < ab.lowMoraleBelow) p += ab.lowMoraleChance;
    if (m.status.attachment < ab.lowAttachmentBelow) p += ab.lowAttachmentChance;
    if (rng.chance(p)) removeMemberFromGroup(ctx, m.id, 'quit');
  }
}
