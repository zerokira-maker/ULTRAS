/**
 * Match plan commands (sez. 16.1). One command edits the plan of a followed-club match:
 *
 *   { type: 'updateMatchdayPlan', matchId, patch: {
 *       choreographyId?: id | null, choreographyCustom?: { design, colours, text },
 *       chantSetlist?: id[], banners?: { kind: 'group' | 'message', text?, topic? }[],
 *       assignments?: { flagWavers?: id[], drummers?: id[], stewards?: id[] },
 *       protest?: 'silence' | 'strike' | 'walkout' | null, arrival?: 'early' | 'normal' | 'late' } }
 *
 * Every part of the patch replaces what the plan had for that field. All parts are
 * validated first: nothing is applied when one fails. Errors are i18n keys:
 *   error.matchday.plan.{notFound|notFollowed|alreadyPlayed|locked|tooFar|noGroup|forbidden}
 *   error.matchday.plan.{unknownChoreography|unknownChant|tooManyChants|duplicate|unknownMember|tooManyAssigned}
 *   error.matchday.banner.{empty|tooLong|vulgar|insult|discriminatory|tooMany|tooManyMessages|duplicateGroup}
 * `locked`: the match started (the plan is sealed at kick-off). `forbidden`: that part
 * is not up to the protagonist (sim/career/powers.ts).
 *
 *   { type: 'askPlanPart', matchId, part }   he offers to see to a part he can only propose: a yes leaves it
 *       to him for this match, a no is final. error.matchday.plan.{forbidden|asked} + those above.
 */
import { z } from 'zod';
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import { idSchema } from '@/data/schemas/common';
import { BANNER_TOPICS, PROTEST_TYPES } from '@/data/schemas/matchdayBalance';
import { sectorClosed } from '@/sim/club/sector';
import { lot } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { askChance, canEdit, partRight } from '@/sim/career/powers';
import { memberLevel } from '@/sim/career/roles';
import { lotKey } from '@/core/lots';
import { MATCH_PARTS, type MatchPart } from '@/data/schemas/powersBalance';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { checkBannerText } from './banners';
import { chantDef } from './chants';
import { choreographyDef } from './choreography';
import { daysBetween, followedSideOf, isFollowedClub, planOf, plannerGroup } from './planBase';
import { ARRIVALS, ASSIGNMENT_ROLES, type BannerEntry, type MatchdayPlan } from './types';

const bannerInputSchema = z.object({
  kind: z.enum(['group', 'message']),
  text: z.string().max(400).optional(),
  topic: z.enum(BANNER_TOPICS).optional(),
});

export const updateMatchdayPlanSchema = z.object({
  type: z.literal('updateMatchdayPlan'),
  matchId: z.string().min(1),
  patch: z.object({
    choreographyId: idSchema.nullable().optional(),
    choreographyCustom: z
      .object({
        design: z.string().max(200).nullable(),
        colours: z.tuple([z.string().max(20), z.string().max(20)]).nullable(),
        text: z.string().max(100).nullable(),
      })
      .optional(),
    chantSetlist: z.array(idSchema).optional(),
    banners: z.array(bannerInputSchema).optional(),
    assignments: z.partialRecord(z.enum(ASSIGNMENT_ROLES), z.array(z.string().min(1))).optional(),
    protest: z.enum(PROTEST_TYPES).nullable().optional(),
    arrival: z.enum(ARRIVALS).optional(),
  }),
});

type Patch = z.infer<typeof updateMatchdayPlanSchema>['patch'];

export const askPlanPartSchema = z.object({
  type: z.literal('askPlanPart'),
  matchId: z.string().min(1),
  part: z.enum(MATCH_PARTS),
});

export const MATCHDAY_COMMAND_SCHEMAS = [updateMatchdayPlanSchema, askPlanPartSchema] as const;

const fail = (key: string): CommandResult => ({ ok: false, errorKey: `error.matchday.${key}` });

/** The curva will not be there: nothing to prepare (also the reason shown by the screen). */
export const SECTOR_CLOSED = 'matchday.locked.sectorClosed';

/** The plan cannot change any more: the match is on, or its pre-match checks are done. */
export function isPlanLocked(ctx: Pick<SimContext, 'world'>, matchId: string): boolean {
  const { world } = ctx;
  return world.liveMatch?.matchId === matchId || (world.matchdayPlans[matchId]?.prematch ?? null) !== null;
}

/** Career level of the protagonist (highest role). */
export function protagonistLevel(ctx: Pick<SimContext, 'world' | 'data'>): number {
  return memberLevel(ctx.data, getProtagonist(ctx.world));
}

export const canEditPart = (ctx: Pick<SimContext, 'world' | 'data'>, part: MatchPart, matchId: string): boolean =>
  canEdit(partRight(ctx.world, ctx.data, part, matchId));

/** The group whose plan for this match can still be changed today, or why it cannot. */
export function openPlan(ctx: Pick<SimContext, 'world' | 'data'>, matchId: string): Group | CommandResult {
  const { world, data } = ctx;
  const loc = findMatch(world, matchId);
  if (!loc) return fail('plan.notFound');
  if (!isFollowedClub(world, loc.match)) return fail('plan.notFollowed');
  if (loc.match.result !== null) return fail('plan.alreadyPlayed');
  if (sectorClosed(world, loc.match)) return { ok: false, errorKey: SECTOR_CLOSED };
  if (isPlanLocked(ctx, matchId)) return fail('plan.locked');
  if (daysBetween(world.date, loc.match.date) > data.balance.matchday.plan.horizonDays) return fail('plan.tooFar');
  return plannerGroup(world) ?? fail('plan.noGroup');
}

/** Once a match for each part: the answer does not change by asking again. */
export function askPart(ctx: SimContext, matchId: string, part: MatchPart): CommandResult {
  const { world, data } = ctx;
  const group = openPlan(ctx, matchId);
  if ('ok' in group) return group;
  const match = findMatch(world, matchId)?.match;
  if (part === 'trip' && match && followedSideOf(world, match) === 'home') return fail('plan.forbidden');
  const right = partRight(world, data, part, matchId);
  if (right !== 'ask') return fail(right === 'none' ? 'plan.forbidden' : 'plan.asked');
  const plan = planOf(world, matchId);
  const yes = lot(world.seed, matchId, lotKey('support', 'asked'), part) < askChance(world, data, data.balance.powers.match[part]);
  plan.asked = { ...plan.asked, [part]: yes };
  return { ok: true };
}

function buildBanners(
  ctx: SimContext,
  matchId: string,
  input: NonNullable<Patch['banners']>,
): BannerEntry[] | CommandResult {
  const cfg = ctx.data.balance.matchday.plan;
  if (input.length > cfg.maxBanners) return fail('banner.tooMany');
  const out: BannerEntry[] = [];
  let messages = 0;
  let group = 0;
  for (const [i, b] of input.entries()) {
    const id = `${matchId}-b${i + 1}`;
    if (b.kind === 'group') {
      group += 1;
      if (group > 1) return fail('banner.duplicateGroup');
      out.push({ id, kind: 'group', text: null, topic: null });
      continue;
    }
    messages += 1;
    if (messages > cfg.maxMessageBanners) return fail('banner.tooManyMessages');
    const check = checkBannerText(ctx.data, b.text ?? '');
    if (!check.ok) return fail(`banner.${check.reason}`);
    out.push({ id, kind: 'message', text: check.text, topic: b.topic ?? 'support' });
  }
  return out;
}

export function updatePlan(ctx: SimContext, matchId: string, patch: Patch): CommandResult {
  const { world, data } = ctx;
  const cfg = data.balance.matchday;
  const group = openPlan(ctx, matchId);
  if ('ok' in group) return group;

  const parts: [MatchPart, boolean][] = [
    ['choreography', patch.choreographyId !== undefined || patch.choreographyCustom !== undefined],
    ['setlist', patch.chantSetlist !== undefined],
    ['banners', patch.banners !== undefined],
    ...ASSIGNMENT_ROLES.map((r): [MatchPart, boolean] => [r, patch.assignments?.[r] !== undefined]),
    ['protest', patch.protest !== undefined],
    ['arrival', patch.arrival !== undefined],
  ];
  for (const [part, touched] of parts) if (touched && !canEditPart(ctx, part, matchId)) return fail('plan.forbidden');

  // Validate everything before touching the plan.
  if (patch.choreographyId && !choreographyDef(data, patch.choreographyId)) return fail('plan.unknownChoreography');
  if (patch.chantSetlist) {
    if (patch.chantSetlist.length > cfg.plan.maxSetlist) return fail('plan.tooManyChants');
    if (new Set(patch.chantSetlist).size !== patch.chantSetlist.length) return fail('plan.duplicate');
    for (const id of patch.chantSetlist) if (!chantDef(data, id)) return fail('plan.unknownChant');
  }
  let banners: BannerEntry[] | undefined;
  if (patch.banners) {
    const built = buildBanners(ctx, matchId, patch.banners);
    if (!Array.isArray(built)) return built;
    banners = built;
  }
  if (patch.assignments) {
    const seen = new Set<string>();
    for (const role of ASSIGNMENT_ROLES) {
      const ids = patch.assignments[role];
      if (!ids) continue;
      if (ids.length > cfg.plan.assignmentLimits[role]) return fail('plan.tooManyAssigned');
      for (const id of ids) {
        if (!group.memberIds.includes(id) || !world.members[id]) return fail('plan.unknownMember');
        if (seen.has(`${role}:${id}`)) return fail('plan.duplicate');
        seen.add(`${role}:${id}`);
      }
    }
  }

  const plan: MatchdayPlan = planOf(world, matchId);
  if (patch.choreographyId !== undefined) {
    if (patch.choreographyId !== plan.choreographyId)
      plan.choreographySetOn = patch.choreographyId === null ? null : world.date;
    plan.choreographyId = patch.choreographyId;
    // His word is the last one: the leader does not plan another (leaderPlan.ts).
    plan.choreographyBy = world.protagonistId;
  }
  if (patch.choreographyCustom) plan.choreographyCustom = patch.choreographyCustom;
  if (patch.chantSetlist) plan.chantSetlist = [...patch.chantSetlist];
  if (banners) plan.banners = banners;
  if (patch.assignments) {
    for (const role of ASSIGNMENT_ROLES) {
      const ids = patch.assignments[role];
      if (ids) plan.assignments[role] = [...ids];
    }
  }
  if (patch.protest !== undefined) {
    // His own protest now: it does not go away with the campaign of the leader (sim/club/npc.ts).
    if (patch.protest !== null) delete plan.protestBy;
    plan.protest = patch.protest;
  }
  if (patch.arrival) plan.arrival = patch.arrival;
  plan.updatedOn = world.date;
  return { ok: true };
}

export const MATCHDAY_COMMAND_HANDLERS = {
  updateMatchdayPlan(ctx: SimContext, cmd: z.infer<typeof updateMatchdayPlanSchema>): CommandResult {
    return updatePlan(ctx, cmd.matchId, cmd.patch);
  },
  askPlanPart(ctx: SimContext, cmd: z.infer<typeof askPlanPartSchema>): CommandResult {
    return askPart(ctx, cmd.matchId, cmd.part);
  },
};
