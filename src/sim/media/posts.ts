/**
 * Posts on the page of our group. Rules: `posts` in the header of src/data/schemas/mediaBalance.ts.
 * Every draw is a lot of seed and date; the text too, so what is shown before is what comes out.
 */
import { addDays, diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { newId, type TextParams, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { PostTone, PostTopic } from '@/data/schemas/mediaBalance';
import { sectorClosed } from '@/sim/club/sector';
import { nextMatch, resolveOpponent, type FollowedMatchRef } from '@/sim/events/context';
import { clubDef } from '@/sim/football/defs';
import { clamp, lot } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { guestsOut } from '@/sim/politics/measures';
import { changeRivalry, getRivalry } from '@/sim/rivals/relations';
import { isEnemy } from '@/sim/rivals/ties';
import { addClubRelation } from '@/sim/support/planBase';
import { crisisResting, startCrisis } from './crisis';
import { groupParams, mediaNews, tellMember } from './messages';
import { checkMilestone } from './social';
import { growFollowers, nudge, pageOf, reachOf } from './state';
import type { SocialPost } from './types';
import { protagonistManages, TOP, type MediaError } from './who';

const TEXTS = ['social', 'post'].join('.');

/** Why something cannot be done now; opensOn: the day a pause ends. */
export interface Block {
  error: MediaError;
  opensOn: string | null;
}

/** Of several pauses, the one that ends last. */
export function longestPause(
  world: World,
  pauses: { error: MediaError; since: string | undefined; days: number }[],
): Block | null {
  let block: Block | null = null;
  for (const { error, since, days } of pauses) {
    const opensOn = since === undefined ? world.date : addDays(since, days);
    if (opensOn > (block?.opensOn ?? world.date)) block = { error, opensOn };
  }
  return block;
}

/* -------------------------------------------------------------- topics */

/** Matches still to play in the next days, today's included. */
function matchesAhead(world: World, data: GameData): FollowedMatchRef[] {
  const out: FollowedMatchRef[] = [];
  let from = 0;
  while (from <= data.balance.media.posts.aheadDays) {
    const next = nextMatch(world, data, from);
    if (!next) break;
    const inDays = diffDays(world.date, next.date);
    if (inDays > data.balance.media.posts.aheadDays) break;
    out.push(next);
    from = inDays + 1;
  }
  return out;
}

/** What there is to say on a topic today; null: nothing, the topic is closed. */
export function talkOf(world: World, data: GameData, topic: PostTopic): { opponentId: string | null } | null {
  const ahead = (fits: (m: FollowedMatchRef) => boolean): { opponentId: string } | null => {
    const match = matchesAhead(world, data).find(fits);
    return match ? { opponentId: match.clubId } : null;
  };
  const neutral = (m: FollowedMatchRef): boolean => findMatch(world, m.matchId)?.match.neutral ?? false;
  switch (topic) {
    case 'community':
    case 'club':
      return { opponentId: null };
    case 'nextHome':
      return ahead((m) => m.home && !neutral(m) && !sectorClosed(world, { id: m.matchId }));
    case 'nextAway':
      return ahead(
        (m) => !m.home && !neutral(m) && !guestsOut(world, data, findMatch(world, m.matchId)!.match),
      );
    case 'rivals':
      return ahead((m) => isEnemy(getRivalry(world, data, world.followedClubId, m.clubId).type));
    case 'win':
    case 'noWin': {
      const last = getProtagonist(world).career.lastMatch;
      if (!last || diffDays(last.date, world.date) > data.balance.media.posts.resultDays) return null;
      const opponentId = resolveOpponent(world, data, 'last');
      return opponentId && (last.outcome === 'win') === (topic === 'win') ? { opponentId } : null;
    }
  }
}

const lastPost = (world: World, fits: (p: SocialPost) => boolean): SocialPost | undefined =>
  world.media.posts.findLast(fits);

export function postBlock(world: World, data: GameData, group: Group, topic: PostTopic): Block | null {
  if (!talkOf(world, data, topic)) return { error: 'topicClosed', opensOn: null };
  const { pauseDays, topicDays } = data.balance.media.posts;
  return longestPause(world, [
    { error: 'postPause', since: lastPost(world, (p) => p.groupId === group.id)?.date, days: pauseDays },
    {
      error: 'topicPause',
      since: lastPost(world, (p) => p.groupId === group.id && p.topic === topic)?.date,
      days: topicDays,
    },
  ]);
}

/* ---------------------------------------------------------------- text */

/** The text a post would have today: never the one used last for the same topic and tone. */
export function postText(world: World, data: GameData, topic: PostTopic, tone: PostTone): string {
  const base = `${TEXTS}.${topic}.${tone}`;
  const variants = Array.from({ length: data.text.variants[base] ?? 0 }, (_, i) => `${base}.v${i + 1}`);
  const used = lastPost(world, (p) => p.topic === topic && p.tone === tone)?.textKey;
  const fresh = variants.length > 1 ? variants.filter((v) => v !== used) : variants;
  const draw = lot(world.seed, world.date, lotKey('media', 'postText'), topic, tone);
  return fresh[Math.floor(draw * fresh.length)] ?? base;
}

export function postParams(
  ctx: Pick<SimContext, 'world' | 'data'>,
  group: Group,
  talk: { opponentId: string | null },
): TextParams {
  return {
    ...groupParams(ctx, group),
    ...(talk.opponentId && { opponent: clubDef(ctx.data, talk.opponentId).name }),
  };
}

/* ------------------------------------------------------------- effects */

/** 0..1: how good the author is at this. */
function skillOf(world: World, authorId: string | null): number {
  const a = world.members[authorId ?? '']?.attributes;
  return a ? (a.communication + a.technology) / 2 / TOP : 0.5;
}

/** Chance that a post goes wrong, 0-1. */
export function crisisChance(
  world: World,
  data: GameData,
  group: Group,
  authorId: string | null,
  topic: PostTopic,
  tone: PostTone,
): number {
  if (crisisResting(world, data, group)) return 0;
  const { tones, risk } = data.balance.media.posts;
  return clamp(tones[tone].crisis * risk[topic] * (1.5 - skillOf(world, authorId)), 0, 1);
}

/** Checked by the caller: who posts and postBlock(). */
export function publishPost(
  ctx: SimContext,
  group: Group,
  authorId: string,
  topic: PostTopic,
  tone: PostTone,
): void {
  const { world, data } = ctx;
  const talk = talkOf(world, data, topic);
  if (!talk) return;
  const cfg = data.balance.media.posts;
  const fx = cfg.tones[tone];
  const quality = 0.5 + skillOf(world, authorId);
  const reach = reachOf(world, data, group);
  const luck = (key: 'crisis' | 'viral'): number => lot(world.seed, world.date, lotKey('media', key), topic);
  const wrong = luck('crisis') < crisisChance(world, data, group, authorId, topic, tone);
  const viral = !wrong && luck('viral') < cfg.viral.chance * quality;

  // What does us good depends on how well it is written, and is lost when it goes wrong.
  const gain = wrong ? 0 : quality;
  const worth = (v: number): number => v * (v > 0 ? gain : 1);
  nudge(group, {
    publicImage: worth(fx.image) * reach,
    respect: worth(fx.respect) * reach,
    reputation: worth(fx.reputation) * reach + (viral ? cfg.viral.reputation : 0),
    // More attention of the police is the bad side here.
    heat: -worth(-fx.heat) * reach,
  });
  if (topic === 'club')
    addClubRelation(world, group.id, wrong ? Math.min(0, cfg.club[tone]) : cfg.club[tone]);
  if (topic === 'rivals' && tone === 'sharp' && talk.opponentId)
    changeRivalry(world, data, world.followedClubId, talk.opponentId, 'insult', cfg.insult);

  const page = pageOf(world, data, group);
  const before = page.followers;
  const post: SocialPost = {
    id: newId(world, 'post'),
    date: world.date,
    groupId: group.id,
    authorId,
    topic,
    tone,
    textKey: postText(world, data, topic, tone),
    params: postParams(ctx, group, talk),
    result: wrong ? 'crisis' : viral ? 'viral' : 'good',
    followers: 0,
  };
  growFollowers(world, data, group, worth(fx.followers) + (viral ? cfg.viral.followers : 0));
  world.media.posts.push(post);
  const excess = world.media.posts.length - cfg.kept;
  if (excess > 0) world.media.posts.splice(0, excess);
  if (wrong) startCrisis(ctx, group, post.id);
  post.followers = page.followers - before;
  if (viral) {
    mediaNews(ctx, group, 'viral');
    if (protagonistManages(world, data, group)) tellMember(ctx, group, 'viral');
  }
  checkMilestone(ctx, group);
}
