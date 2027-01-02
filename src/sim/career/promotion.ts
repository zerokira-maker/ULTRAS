/**
 * Promotions (sez. 9.2): the protagonist applies for a role (levels up to balance
 * career.candidacy.maxApplicableLevel = 5); applications are judged at the first
 * week end after evaluationDelayDays by the role's body (sim/career/votes.ts):
 *   'supervisor' (levels 1-2): single NPC decider (supervisorFor: role supervisors ->
 *       vice leader -> leader), score threshold + best NPC competitor (M2 rule);
 *   'board' / 'assembly' (levels 3-5) and 'curva' (curva roles): score threshold as
 *       eligibility gate, then runVote among the protagonist and the best
 *       votes.competitors NPCs. The tally is kept in career.votes.
 * One never applies downwards ('below'), and an office held in the past opens the next ones
 * like a present one (roleHistory), except those of the curva: they ask for what he is today, like the
 * confirmation of June (sim/curva/confirmation.ts). With two offices a new one takes the place of the lower.
 * NPC proposals: sim/career/proposals.ts. Demotions/expulsions: sim/career/discipline.ts.
 * NPC offices (assembly, vacancies): sim/career/appointments.ts.
 *
 * Candidacy score (0-100), weights in balance/career.json candidacy.weights:
 *   respect                      status.respect                       (0-100)
 *   attributes                   mean(role.keyAttributes) * 5         (5-100)
 *   seniority                    min(yearsInGroup, cap) / cap * 100
 *   relation                     (relation with decider + 100) / 2    (0-100, 50 without decider)
 *   attendance                   min(season attendance, cap) / cap * 100
 * Accepted if score + U(-noise, noise) >= thresholdByLevel[level] and, for roles
 * with limited capacity, >= the best NPC competitor (who otherwise gets the role).
 */
import { diffDays, month } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { isBarred } from '@/sim/economy/accounts';
import { movePurse } from '@/sim/economy/purse';
import { canPay, getProtagonist } from '@/sim/members/people';
import { average } from '@/sim/members/growth';
import { getRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { affiliatedGroup } from '@/sim/events/context';
import { dropLeaderDecisions } from '@/sim/events/engine';
import { supervisorFor } from '@/sim/group/queries';
import { ROLE, type RoleDef } from '@/data/schemas/content';
import { hasVacancyFor, npcCandidates } from './appointments';
import { assignRole, holdsOrImplies, isRole, officeLeftFor, removeRole, roleCapacity, roleDef } from './roles';
import { trustTerm } from './trust';
import type { CandidacyVerdict } from './types';
import { keepVerdict, voicesOf, weakTerms } from './verdict';
import { runVote, voteBodyFor, type VoteResult } from './votes';

/** world.flags key prefix set when a group expels the protagonist (blocks re-joining it). */
export const EXPELLED_FLAG_PREFIX = 'expelledFrom.';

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

/** Points of the score earned with the tasks, for who decides alone. */
export function trustPoints(world: World, data: GameData, deciderId: string | null): number {
  return deciderId ? trustTerm(world, data, deciderId) * data.balance.career.tasks.trust.candidacy : 0;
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
  'below',
  'expelled',
  'barred',
] as const;
export type ApplicationBlocker = (typeof APPLICATION_BLOCKERS)[number];

/** The offices (not the steps every member goes through) the protagonist has had, the present ones included. */
export function pastOffices(world: World, data: GameData): Set<string> {
  const p = getProtagonist(world);
  const all = [...p.roles, ...p.career.roleHistory.map((s) => s.roleId)];
  return new Set(all.filter((r) => isRole(data, r) && !roleDef(data, r).base));
}

/**
 * `def` lies below what he is now: a lower level, or a step that leads to a role he holds (the only one, or the
 * spokesperson for who is already the reference of the whole curva).
 */
function isBelow(data: GameData, roles: string[], def: RoleDef): boolean {
  return roles.some((r) => {
    const held = roleDef(data, r);
    if (held.level !== def.level) return !held.base && held.level > def.level;
    const { anyRole } = held.requires;
    return held.scope === def.scope && anyRole.includes(def.id) && (anyRole.length === 1 || def.scope === 'curva');
  });
}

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
  else if (isBelow(data, p.roles, def)) out.push('below');
  if (def.requires.anyRole.length > 0) {
    const past = def.scope === 'curva' ? new Set<string>() : pastOffices(world, data);
    if (!def.requires.anyRole.some((r) => past.has(r) || holdsOrImplies(data, p, r))) out.push('requiresRole');
  }
  if (p.status.respect < def.requires.minRespect) out.push('respect');
  const days = p.joinedOn ? diffDays(p.joinedOn, world.date) : 0;
  if (days < def.requires.minDaysInGroup) out.push('daysInGroup');
  if (def.applicationMonths.length > 0 && !def.applicationMonths.includes(month(world.date)))
    out.push('window');
  if (!canPay(p, def.fee)) out.push('money');
  if (p.career.applications.some((a) => a.roleId === roleId)) out.push('pending');
  const rejected = p.career.rejections[roleId];
  if (rejected && diffDays(rejected, world.date) < cfg.reapplyCooldownDays) out.push('cooldown');
  if (group && !hasVacancyFor(world, data, group, roleId)) out.push('noVacancy');
  if (group && world.flags[EXPELLED_FLAG_PREFIX + group.id] !== undefined && p.groupId === null)
    out.push('expelled');
  if (group && roleId === ROLE.treasurer && isBarred(group, p.id)) out.push('barred');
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
  // What now lies below him is no longer worth waiting for.
  p.career.applications = p.career.applications.filter((a) => !isBelow(data, p.roles, roleDef(data, a.roleId)));
  ctx.bus.emit('career:roleGranted', { roleId, source });
  return true;
}

/** An office won by candidacy, with the message that says so, and which one he had to leave for it. */
export function grantWithNotice(ctx: SimContext, roleId: string, group: string, verdictId?: string): void {
  const left = officeLeftFor(ctx.data, getProtagonist(ctx.world), roleId);
  grantProtagonistRole(ctx, roleId, 'candidacy');
  pushMessage(ctx, {
    kind: 'info',
    titleKey: 'inbox.career.roleGranted.title',
    bodyKey: `inbox.career.roleGranted.${left ? 'bodyLeft' : 'body'}`,
    params: { roleId, group, ...(left && { left }) },
    important: true,
    ...(verdictId && { refId: verdictId }),
  });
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
  dropLeaderDecisions(world, data);
  return true;
}

/** Best NPC competitor for a capacity-limited role: [memberId, score] or null. */
function bestCompetitor(ctx: SimContext, roleId: string, deciderId: string | null): [string, number] | null {
  const group = affiliatedGroup(ctx.world);
  if (!group) return null;
  return npcCandidates(ctx.world, ctx.data, group, roleId, { deciderId, limit: 1 })[0] ?? null;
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
    // Overtaken by a higher office given a moment ago.
    if (isBelow(data, p.roles, roleDef(data, roleId))) continue;
    const group = affiliatedGroup(world);
    const blockers = applicationBlockers(world, data, roleId).filter(
      (b) => b !== 'window' && b !== 'pending',
    );
    const params = { roleId, group: group?.name ?? '' };
    const reject = (reason: string, extra: Record<string, string> = {}, verdictId?: string) => {
      p.career.rejections[roleId] = world.date;
      pushMessage(ctx, {
        kind: 'info',
        titleKey: 'inbox.career.applicationRejected.title',
        bodyKey: `inbox.career.applicationRejected.body.${reason}`,
        params: { ...params, ...extra },
        important: true,
        ...(verdictId && { refId: verdictId }),
      });
    };
    if (blockers.length > 0 || !group) {
      reject('requirements');
      continue;
    }
    const def = roleDef(data, roleId);
    const body = voteBodyFor(data, roleId);
    const deciderId = body === 'supervisor' ? supervisorFor(data, group, roleId, [p.id]) : null;
    const mine = candidacyScore(world, data, p.id, roleId, deciderId);
    const score = mine.total + trustPoints(world, data, deciderId) + ctx.rng.range(-cfg.noise, cfg.noise);
    /** Who was for him, who was not, and what he lacks: with one decider, the voice is his. */
    const verdict = (won: boolean, rival: string | null, vote?: VoteResult): string => {
      const decider = deciderId ? world.members[deciderId] : undefined;
      const good = decider && trustTerm(world, data, decider.id) >= 0.3;
      const voice: CandidacyVerdict['yes'] = decider
        ? [{ id: decider.id, name: `${decider.firstName} ${decider.lastName}`, why: won && good ? 'trust' : won && mine.relation >= 65 ? 'relation' : !won && mine.relation < 45 ? 'relation' : 'score' }]
        : [];
      const voices = vote ? voicesOf(world, data, vote) : { yes: won ? voice : [], no: won ? [] : voice };
      return keepVerdict(world, { roleId, body, won, rival, ...voices, lacks: won ? [] : weakTerms(data, mine) });
    };
    const threshold = cfg.thresholdByLevel[def.level] ?? 100;
    if (score < threshold) {
      reject('score', {}, verdict(false, null));
      continue;
    }
    let why: string;
    if (body !== 'supervisor') {
      const rivals = npcCandidates(world, data, group, roleId, {
        limit: data.balance.career.votes.competitors,
      });
      const vote = runVote(ctx, {
        groupId: group.id,
        roleId,
        candidates: [p.id, ...rivals.map(([id]) => id)],
        body,
      });
      p.career.votes.push({
        roleId,
        date: world.date,
        body,
        tally: { ...vote.tally },
        winnerId: vote.winnerId,
      });
      if (p.career.votes.length > 10) p.career.votes.shift();
      const m = vote.winnerId && vote.winnerId !== p.id ? world.members[vote.winnerId] : undefined;
      why = verdict(vote.winnerId === p.id, m ? `${m.firstName} ${m.lastName}` : null, vote);
      if (vote.winnerId !== p.id) {
        if (m) {
          assignRole(world, data, m.id, roleId, group.id);
          reject('outscored', { rival: `${m.firstName} ${m.lastName}` }, why);
        } else reject('vote', {}, why);
        continue;
      }
    } else {
      const rival = roleCapacity(def, group) !== null ? bestCompetitor(ctx, roleId, deciderId) : null;
      if (rival && rival[1] > score) {
        const m = world.members[rival[0]];
        const name = m ? `${m.firstName} ${m.lastName}` : '';
        why = verdict(false, name);
        if (m) assignRole(world, data, m.id, roleId, group.id);
        reject('outscored', { rival: name }, why);
        continue;
      }
      why = verdict(true, null);
    }
    movePurse(world, data, 'fees', -def.fee);
    grantWithNotice(ctx, roleId, group.name, why);
  }
}
