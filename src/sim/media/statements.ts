/**
 * Official statements of our group. Rules: `statements` in the header of
 * src/data/schemas/mediaBalance.ts. Each answers an occasion, once; the one on the club has none.
 */
import { addDays, diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { newId, type TextParams, type World } from '@/core/world';
import { personParams } from '@/core/text';
import type { GameData } from '@/data/loader';
import type { StatementStance, StatementSubject } from '@/data/schemas/mediaBalance';
import { isFight } from '@/sim/clashes/consequences';
import { clubDef } from '@/sim/football/defs';
import { lot } from '@/sim/football/math';
import { clubState } from '@/sim/football/state';
import type { Group } from '@/sim/group/types';
import { fullName } from '@/sim/members/people';
import { addClubRelation } from '@/sim/support/planBase';
import { awayFixture } from '@/sim/trips/plan';
import { endCrisis } from './crisis';
import { groupParams, mediaNews, tellMember } from './messages';
import { longestPause, type Block } from './posts';
import { crisisOf, nudge, reachOf } from './state';
import type { Statement } from './types';
import { eloquence } from './who';

export interface Occasion {
  /** Null: nothing to answer (on the club). */
  refId: string | null;
  since: string;
  opponentId: string | null;
}

/** The next trip still to make that the questura has banned or shut to residents. */
function restrictedTrip(world: World, data: GameData): Occasion | null {
  const trips = Object.entries(world.matchdayPlans).flatMap(([id, { travel }]) => {
    const p = travel?.prescriptions;
    const f = p?.decided && (p.banned || p.residentsBan) ? awayFixture(world, id) : null;
    return f && !f.match.result && f.match.date >= world.date ? [f] : [];
  });
  const first = trips.sort((a, b) => (a.match.date < b.match.date ? -1 : 1))[0];
  if (!first) return null;
  const since = addDays(first.match.date, -data.balance.trips.prescriptions.decideDays);
  return { refId: first.match.id, since, opponentId: first.opponentId };
}

/** What there is to answer today on a subject; null: nothing. */
export function occasionOf(
  world: World,
  data: GameData,
  group: Group,
  subject: StatementSubject,
): Occasion | null {
  const recent = (date: string): boolean =>
    diffDays(date, world.date) <= data.balance.media.statements.occasionDays;
  switch (subject) {
    case 'clash': {
      const c = world.clashes.history.findLast(
        (r) => r.context.groupId === group.id && isFight(r.resolution),
      );
      return c && recent(c.date)
        ? { refId: c.id, since: c.date, opponentId: c.context.opponentClubId }
        : null;
    }
    case 'sanction': {
      const s = clubState(world, world.followedClubId).sanctions.at(-1);
      return s && recent(s.date) ? { refId: s.id, since: s.date, opponentId: null } : null;
    }
    case 'restrictions':
      return restrictedTrip(world, data);
    case 'club':
      return { refId: null, since: world.date, opponentId: null };
    case 'crisis': {
      const c = crisisOf(world, group.id);
      return c && { refId: c.since, since: c.since, opponentId: null };
    }
  }
}

const ours = (world: World, group: Group): Statement[] =>
  world.media.statements.filter((s) => s.groupId === group.id);

export function statementBlock(
  world: World,
  data: GameData,
  group: Group,
  subject: StatementSubject,
): Block | null {
  const occasion = occasionOf(world, data, group, subject);
  if (!occasion) return { error: subject === 'crisis' ? 'noCrisis' : 'noOccasion', opensOn: null };
  const same = ours(world, group).filter((s) => s.subject === subject);
  if (occasion.refId !== null && same.some((s) => s.refId === occasion.refId))
    return { error: 'answered', opensOn: null };
  const { pauseDays, clubDays } = data.balance.media.statements;
  return longestPause(world, [
    { error: 'statementPause', since: ours(world, group).at(-1)?.date, days: pauseDays },
    { error: 'clubPause', since: subject === 'club' ? same.at(-1)?.date : undefined, days: clubDays },
  ]);
}

export function statementParams(
  ctx: Pick<SimContext, 'world' | 'data'>,
  group: Group,
  occasion: Occasion,
): TextParams {
  return {
    ...groupParams(ctx, group),
    ...(occasion.opponentId && { opponent: clubDef(ctx.data, occasion.opponentId).name }),
  };
}

export const statementKey = (subject: StatementSubject, stance: StatementStance): string =>
  `statement.${subject}.${stance}`;

/** What one more statement is worth, 1 when there were none lately. */
export function statementWorth(world: World, data: GameData, group: Group): number {
  const { inflation, inflationDays } = data.balance.media.statements;
  const n = ours(world, group).filter((s) => diffDays(s.date, world.date) < inflationDays).length;
  return 1 / (1 + inflation * n);
}

/** Checked by the caller: who speaks and statementBlock(). */
export function issueStatement(
  ctx: SimContext,
  group: Group,
  authorId: string,
  subject: StatementSubject,
  stance: StatementStance,
): void {
  const { world, data } = ctx;
  const occasion = occasionOf(world, data, group, subject);
  if (!occasion) return;
  const { stances, weights, kept } = data.balance.media.statements;
  const fx = stances[stance];
  const weight = weights[subject] * reachOf(world, data, group) * statementWorth(world, data, group);
  nudge(group, {
    publicImage: fx.image * weight,
    respect: fx.respect * weight,
    reputation: fx.reputation * weight,
    heat: fx.heat * weight,
  });
  addClubRelation(world, group.id, fx.club * weight);

  const key = statementKey(subject, stance);
  const list = world.media.statements;
  list.push({
    id: newId(world, 'statement'),
    date: world.date,
    groupId: group.id,
    authorId,
    subject,
    stance,
    titleKey: `${key}.title`,
    bodyKey: `${key}.body`,
    params: statementParams(ctx, group, occasion),
    refId: occasion.refId,
  });
  if (list.length > kept) list.splice(0, list.length - kept);

  mediaNews(ctx, group, `statement-${stance}`);
  const author = world.members[authorId];
  if (author && authorId !== world.protagonistId)
    tellMember(ctx, group, 'statement', {
      params: personParams('author', fullName(author), author.gender),
      people: [{ id: author.id, name: fullName(author) }],
    });
  if (subject !== 'crisis') return;
  const { end, endSkill } = data.balance.media.crisis;
  const chance = end[stance] + endSkill * eloquence(world, authorId);
  if (lot(world.seed, world.date, lotKey('media', 'crisisEnd')) < chance) endCrisis(ctx);
}
