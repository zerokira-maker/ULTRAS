/**
 * Promotions (sez. 9.2), M2 scope: the protagonist applies for a role (levels
 * up to balance career.candidacy.maxApplicableLevel); applications are judged at
 * the first week end after evaluationDelayDays by a single NPC decider
 * (supervisorFor: role supervisors -> vice leader -> leader).
 *
 * Candidacy score (0-100), weights in balance/career.json candidacy.weights:
 *   respect                      status.respect                       (0-100)
 *   attributes                   mean(role.keyAttributes) * 5         (5-100)
 *   seniority                    min(yearsInGroup, cap) / cap * 100
 *   relation                     (relation with decider + 100) / 2    (0-100, 50 without decider)
 *   attendance                   min(season attendance, cap) / cap * 100
 * Accepted if score + U(-noise, noise) >= thresholdByLevel[level] and, for roles
 * with limited capacity, >= the best NPC competitor (who otherwise gets the role).
 *
 * M3 adds: board/assembly votes for levels 3-5, NPC-driven proposals, demotions.
 */
import { diffDays, month } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { getProtagonist } from '@/sim/members/people';
import { average } from '@/sim/members/growth';
import { getRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { affiliatedGroup } from '@/sim/events/context';
import { supervisorFor } from '@/sim/group/queries';
import { ROLE } from '@/data/schemas/content';
import { assignRole, hasVacancy, holdsOrImplies, isRole, removeRole, roleCapacity, roleDef } from './roles';

export interface CandidacyScore {
  respect: number;
  attributes: number;
  seniority: number;
  relation: number;
  attendance: number;
  /** Weighted sum, 0-100. */
  total: number;
}

function yearsInGroup(world: World, m: Member): number {
  const byDate = m.joinedOn ? diffDays(m.joinedOn, world.date) / 365 : 0;
  return Math.max(m.yearsInGroup, byDate);
}

export function candidacyScore(
  world: World,
  data: GameData,
  memberId: string,
  roleId: string,
  deciderId: string | null,
): CandidacyScore {
  const cfg = data.balance.career.candidacy;
  const m = world.members[memberId];
  if (!m) throw new Error(`Unknown member ${memberId}`);
  const def = roleDef(data, roleId);
  const terms = {
    respect: m.status.respect,
    attributes: average(m, def.keyAttributes) * 5,
    seniority: (Math.min(yearsInGroup(world, m), cfg.seniorityCapYears) / cfg.seniorityCapYears) * 100,
    relation: deciderId ? (getRelation(world, memberId, deciderId) + 100) / 2 : 50,
    attendance:
      (Math.min(m.attendance.season.home + m.attendance.season.away, cfg.attendanceCap) / cfg.attendanceCap) *
      100,
  };
  const w = cfg.weights;
  const total =
    w.respect * terms.respect +
    w.attributes * terms.attributes +
    w.seniority * terms.seniority +
    w.relation * terms.relation +
    w.attendance * terms.attendance;
  return { ...terms, total: Math.round(total * 10) / 10 };
}

/** Reasons that block an application; i18n label `error.career.<code>`. */
export const APPLICATION_BLOCKERS = [
  'unknownRole',
  'notApplicable',
  'noGroup',
  'alreadyHeld',
  'requiresRole',
  'respect',
  'daysInGroup',
  'window',
  'money',
  'pending',
  'cooldown',
  'noVacancy',
  'slotsFull',
] as const;
export type ApplicationBlocker = (typeof APPLICATION_BLOCKERS)[number];

/** Why the protagonist cannot apply for `roleId` now (empty = can apply). */
export function applicationBlockers(world: World, data: GameData, roleId: string): ApplicationBlocker[] {
  if (!isRole(data, roleId)) return ['unknownRole'];
  const cfg = data.balance.career.candidacy;
  const def = roleDef(data, roleId);
  const p = getProtagonist(world);
  const group = affiliatedGroup(world);
  const out: ApplicationBlocker[] = [];
  if (def.auto || def.level > cfg.maxApplicableLevel) out.push('notApplicable');
  if (!group) out.push('noGroup');
  if (holdsOrImplies(data, p, roleId)) out.push('alreadyHeld');
  if (def.requires.anyRole.length > 0 && !def.requires.anyRole.some((r) => holdsOrImplies(data, p, r)))
    out.push('requiresRole');
  if (p.status.respect < def.requires.minRespect) out.push('respect');
  const days = p.joinedOn ? diffDays(p.joinedOn, world.date) : 0;
  if (days < def.requires.minDaysInGroup) out.push('daysInGroup');
  if (def.applicationMonths.length > 0 && !def.applicationMonths.includes(month(world.date)))
    out.push('window');
  if (p.personalMoney < def.fee) out.push('money');
  if (p.career.applications.some((a) => a.roleId === roleId)) out.push('pending');
  const rejected = p.career.rejections[roleId];
  if (rejected && diffDays(rejected, world.date) < cfg.reapplyCooldownDays) out.push('cooldown');
  if (group && !hasVacancy(data, group, roleId)) out.push('noVacancy');
  // sez. 9: one primary + one secondary role. A third specialization needs a resignation first.
  if (!def.base && p.roles.filter((r) => !roleDef(data, r).base).length >= 2) out.push('slotsFull');
  return out;
}

/** Gives a role to the protagonist: role slots, group membership, role history, bus event. */
export function grantProtagonistRole(
  ctx: SimContext,
  roleId: string,
  source: 'candidacy' | 'event' | 'ladder' = 'event',
): boolean {
  const { world, data } = ctx;
  if (!isRole(data, roleId)) return false;
  const p = getProtagonist(world);
  const change = assignRole(world, data, p.id, roleId, p.career.affiliatedGroupId ?? undefined);
  if (change.added.length === 0 && change.removed.length === 0) return false;
  for (const spell of p.career.roleHistory) {
    if (spell.to === null && change.removed.includes(spell.roleId)) spell.to = world.date;
  }
  for (const r of change.added) p.career.roleHistory.push({ roleId: r, from: world.date, to: null });
  ctx.bus.emit('career:roleGranted', { roleId, source });
  return true;
}

/**
 * The protagonist gives up a specialization (command resignRole). Base roles
 * cannot be resigned here (leaving the group is an M3 event). Without
 * specializations left he goes back to card-holder.
 */
export function resignProtagonistRole(ctx: SimContext, roleId: string): boolean {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  if (!p.roles.includes(roleId) || !isRole(data, roleId) || roleDef(data, roleId).base) return false;
  const change = removeRole(world, data, p.id, roleId);
  for (const spell of p.career.roleHistory)
    if (spell.to === null && change.removed.includes(spell.roleId)) spell.to = world.date;
  if (p.roles.length === 0) grantProtagonistRole(ctx, ROLE.cardHolder, 'event');
  return true;
}

/** Best NPC competitor for a capacity-limited role: [memberId, score] or null. */
function bestCompetitor(ctx: SimContext, roleId: string, deciderId: string | null): [string, number] | null {
  const { world, data } = ctx;
  const group = affiliatedGroup(world);
  if (!group) return null;
  const def = roleDef(data, roleId);
  let best: [string, number] | null = null;
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (!m || id === world.protagonistId || id === deciderId) continue;
    // Candidates: members below the role (base roles of the same level count as below).
    const outranks = m.roles.some((r) => {
      const held = roleDef(data, r);
      return held.level > def.level || (!held.base && held.level >= def.level);
    });
    if (outranks || holdsOrImplies(data, m, roleId)) continue;
    if (def.requires.anyRole.length > 0 && !def.requires.anyRole.some((r) => holdsOrImplies(data, m, r)))
      continue;
    if (m.status.respect < def.requires.minRespect) continue;
    const score = candidacyScore(world, data, id, roleId, deciderId).total;
    if (!best || score > best[1]) best = [id, score];
  }
  return best;
}

/** Week end: judges applications older than evaluationDelayDays. */
export function evaluateApplications(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.career.candidacy;
  const p = getProtagonist(world);
  const due = p.career.applications.filter(
    (a) => diffDays(a.appliedOn, world.date) >= cfg.evaluationDelayDays,
  );
  if (due.length === 0) return;
  p.career.applications = p.career.applications.filter((a) => !due.includes(a));

  for (const app of due) {
    const roleId = app.roleId;
    const group = affiliatedGroup(world);
    const blockers = applicationBlockers(world, data, roleId).filter(
      (b) => b !== 'window' && b !== 'pending',
    );
    const params = { roleId, group: group?.name ?? '' };
    const reject = (reason: string, extra: Record<string, string> = {}) => {
      p.career.rejections[roleId] = world.date;
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.career.applicationRejected.title',
        bodyKey: `inbox.career.applicationRejected.body.${reason}`,
        params: { ...params, ...extra },
        important: true,
      });
    };
    if (blockers.length > 0 || !group) {
      reject('requirements');
      continue;
    }
    const def = roleDef(data, roleId);
    const deciderId = supervisorFor(data, group, roleId, [p.id]);
    const score =
      candidacyScore(world, data, p.id, roleId, deciderId).total + ctx.rng.range(-cfg.noise, cfg.noise);
    const threshold = cfg.thresholdByLevel[def.level] ?? 100;
    const rival = roleCapacity(def, group) !== null ? bestCompetitor(ctx, roleId, deciderId) : null;
    if (score < threshold) {
      reject('score');
      continue;
    }
    if (rival && rival[1] > score) {
      const m = world.members[rival[0]];
      if (m) assignRole(world, data, m.id, roleId, group.id);
      reject('outscored', { rival: m ? `${m.firstName} ${m.lastName}` : '' });
      continue;
    }
    p.personalMoney -= def.fee;
    grantProtagonistRole(ctx, roleId, 'candidacy');
    pushMessage(ctx, {
      kind: 'info',
      titleKey: 'inbox.career.roleGranted.title',
      bodyKey: 'inbox.career.roleGranted.body',
      params,
      important: true,
    });
  }
}
