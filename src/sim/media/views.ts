/** View model of the media screen (sez. 23, 26 no. 17). Read only, no RNG. */
import type { GameDate } from '@/core/date';
import type { ID, TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import {
  POST_TONES,
  POST_TOPICS,
  STATEMENT_STANCES,
  STATEMENT_SUBJECTS,
  type OutletDef,
  type OutletKind,
  type PostTone,
  type PostTopic,
  type StatementStance,
  type StatementSubject,
} from '@/data/schemas/mediaBalance';
import { seasonStart } from '@/sim/club/agreements';
import { clubGroup } from '@/sim/club/who';
import { moodOf } from '@/sim/curva/common';
import type { Group } from '@/sim/group/types';
import { fullName } from '@/sim/members/people';
import type { NewsItem, NewsScope } from './news';
import { crisisChance, postBlock, postParams, postText, talkOf, type Block } from './posts';
import { crisisOf, pageSeen, reachOf } from './state';
import {
  occasionOf,
  statementBlock,
  statementKey,
  statementParams,
  statementWorth,
  type Occasion,
} from './statements';
import type { NewsTone, PostResult } from './types';
import { managedGroup, mediaErrorKey, pageRunner, spokenGroup, type MediaError } from './who';

export type Mood = 'low' | 'medium' | 'high';

export interface NewsView {
  id: ID;
  date: GameDate;
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  scope: NewsScope;
  important: boolean;
  /** About a fanbase twinned with ours. */
  twins?: true;
  outlet: string;
  outletKind: OutletKind;
  /** Null: not about our group. */
  tone: NewsTone | null;
}

export interface PostOptionView {
  tone: PostTone;
  /** The very text that would be published today. */
  textKey: string;
  params: TextParams;
  /** Risk that it goes wrong. */
  risk: Mood;
}

export interface PostTopicView {
  topic: PostTopic;
  /** Null: can be published now. Else error.media.<key>. */
  blockedKey: string | null;
  /** With blockedKey for a pause: the day it opens again. */
  opensOn: GameDate | null;
  /** Empty when the topic has nothing to talk about today (its texts would lack params). */
  options: PostOptionView[];
}

export interface PostView {
  id: ID;
  date: GameDate;
  author: string;
  topic: PostTopic;
  tone: PostTone;
  textKey: string;
  params: TextParams;
  result: PostResult;
  followers: number;
}

export interface StatementOptionView {
  stance: StatementStance;
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  /** Whom it pleases or not, today: sign of the effect on image, respect, club relation, police attention. */
  effects: { image: -1 | 0 | 1; respect: -1 | 0 | 1; club: -1 | 0 | 1; heat: -1 | 0 | 1 };
}

export interface StatementSubjectView {
  subject: StatementSubject;
  blockedKey: string | null;
  opensOn: GameDate | null;
  /** Latest news about it, to show what it answers. */
  about: { titleKey: string; params: TextParams; date: GameDate; outlet: string } | null;
  options: StatementOptionView[];
}

export interface StatementView {
  id: ID;
  date: GameDate;
  author: string;
  subject: StatementSubject;
  stance: StatementStance;
  titleKey: string;
  bodyKey: string;
  params: TextParams;
}

export interface MediaView {
  /** Null: no group in the curva. */
  group: { id: ID; name: string } | null;
  /** Public image of the group, whole 0-100. */
  image: number;
  /** What the image is worth today: severity of police and questura, warmth of the club. */
  imageEffects: { police: 'better' | 'same' | 'worse'; club: 'better' | 'same' | 'worse' };
  social: {
    followers: number;
    /** Compared with a month end ago; null: no history yet. */
    trend: number | null;
    history: { date: GameDate; followers: number }[];
    /** How followed it is for a group of its size: weight of its words. */
    reach: Mood;
    /** Who runs the page today (name), and whether the protagonist can post. */
    manager: string | null;
    manages: boolean;
    topics: PostTopicView[];
    /** Newest first. */
    posts: PostView[];
  };
  statements: {
    /** The protagonist can issue them. */
    speaks: boolean;
    subjects: StatementSubjectView[];
    /** Weight of one more statement: low after too many. */
    worth: Mood;
    /** Newest first. */
    list: StatementView[];
  };
  crisis: { since: GameDate; until: GameDate; fromPost: boolean } | null;
  /** Tones of the news about our group this season, by outlet (outlets.json order). */
  press: {
    outletId: ID;
    name: string;
    kind: OutletKind;
    scope: NewsScope;
    stance: 'friendly' | 'balanced' | 'severe';
    bad: number;
    neutral: number;
    good: number;
  }[];
}

/* ----------------------------------------------------------------- news */

const outletOf = (data: GameData, id: string): OutletDef | undefined =>
  data.world.outlets.outlets.find((o) => o.id === id);

/** Newest first. */
export function getNewsFeed(world: World, data: GameData, limit = 50, twinsOnly = false): NewsView[] {
  return world.news
    .filter((n) => !twinsOnly || n.twins)
    .slice(-limit)
    .reverse()
    .map(({ outletId, params, ...n }) => {
      const outlet = outletOf(data, outletId);
      return { ...n, params: { ...params }, outlet: outlet?.name ?? '', outletKind: outlet?.kind ?? 'web' };
    });
}

/** News that told what each subject answers, first part of their keys. */
const ABOUT: Record<StatementSubject, readonly string[]> = {
  clash: ['clash.'],
  sanction: ['matchday.sanction.', 'clubLife.closed-sector'],
  restrictions: [],
  club: [],
  crisis: ['media.crisis.'],
};

function aboutOf(
  world: World,
  data: GameData,
  subject: StatementSubject,
  occasion: Occasion | null,
): StatementSubjectView['about'] {
  if (!occasion) return null;
  const tells = (n: NewsItem): boolean =>
    n.date >= occasion.since && ABOUT[subject].some((k) => n.titleKey.startsWith(`news.${k}`));
  const item = world.news.findLast(tells);
  if (!item) return null;
  const { titleKey, params, date, outletId } = item;
  return { titleKey, params: { ...params }, date, outlet: outletOf(data, outletId)?.name ?? '' };
}

/** Tones of the season, by outlet. */
function pressOf(world: World, data: GameData): MediaView['press'] {
  const from = seasonStart(world, data);
  const { moods } = data.balance.club.requests;
  return data.world.outlets.outlets.map(({ id, name, kind, scope, stance }) => {
    const count = (tone: NewsTone): number =>
      world.news.filter((n) => n.outletId === id && n.tone === tone && n.date >= from).length;
    const side = moodOf((stance + 1) / 2, moods);
    return {
      outletId: id,
      name,
      kind,
      scope,
      stance: side === 'high' ? 'friendly' : side === 'low' ? 'severe' : 'balanced',
      bad: count(-1),
      neutral: count(0),
      good: count(1),
    };
  });
}

/* ------------------------------------------------------------ the screen */

const sign = (v: number): -1 | 0 | 1 => (v > 0 ? 1 : v < 0 ? -1 : 0);
const nameOf = (world: World, id: string | null): string | null => {
  const m = id ? world.members[id] : undefined;
  return m ? fullName(m) : null;
};

export function getMedia(world: World, data: GameData): MediaView {
  const group = clubGroup(world);
  const { neutralImage, followers, posts, statements } = data.balance.media;
  const { moods } = data.balance.club.requests;
  const manager = managedGroup(world, data);
  const speaker = spokenGroup(world, data);
  const image = Math.round(group?.stats.publicImage ?? 0);
  const likes = image > neutralImage ? 'better' : image < neutralImage ? 'worse' : 'same';
  const page = group && pageSeen(world, data, group);
  const lastMonth = page?.history.at(-1);
  const crisis = crisisOf(world, group?.id);
  // Who cannot post sees the risk of who does it for the group.
  const authorId = typeof manager !== 'string' ? world.protagonistId : group && pageRunner(group);

  const blockOf = (
    who: Group | MediaError,
    block: (g: Group) => Block | null,
  ): Pick<PostTopicView, 'blockedKey' | 'opensOn'> => {
    const b = typeof who === 'string' ? { error: who, opensOn: null } : block(who);
    return { blockedKey: b && mediaErrorKey(b.error), opensOn: b?.opensOn ?? null };
  };

  const topicView = (topic: PostTopic): PostTopicView => {
    const talk = group && talkOf(world, data, topic);
    return {
      topic,
      ...blockOf(manager, (g) => postBlock(world, data, g, topic)),
      options: !talk
        ? []
        : POST_TONES.map((tone) => ({
            tone,
            textKey: postText(world, data, topic, tone),
            params: postParams({ world, data }, group, talk),
            risk: moodOf(crisisChance(world, data, group, authorId, topic, tone), {
              low: posts.hint.medium,
              high: posts.hint.high,
            }),
          })),
    };
  };

  const subjectView = (subject: StatementSubject): StatementSubjectView => {
    const occasion = group && occasionOf(world, data, group, subject);
    return {
      subject,
      ...blockOf(speaker, (g) => statementBlock(world, data, g, subject)),
      about: aboutOf(world, data, subject, occasion),
      options: !occasion
        ? []
        : STATEMENT_STANCES.map((stance) => {
            const fx = statements.stances[stance];
            const key = statementKey(subject, stance);
            return {
              stance,
              titleKey: `${key}.title`,
              bodyKey: `${key}.body`,
              params: statementParams({ world, data }, group, occasion),
              effects: {
                image: sign(fx.image),
                respect: sign(fx.respect),
                club: sign(fx.club),
                heat: sign(fx.heat),
              },
            };
          }),
    };
  };

  const { min, max } = followers.reach;
  return {
    group: group && { id: group.id, name: group.name },
    image,
    imageEffects: { police: likes, club: likes },
    social: {
      followers: page?.followers ?? 0,
      trend: page && lastMonth ? page.followers - lastMonth.followers : null,
      history: (page?.history ?? []).map((h) => ({ ...h })),
      reach: group ? moodOf((reachOf(world, data, group) - min) / (max - min), moods) : 'low',
      manager: group && nameOf(world, pageRunner(group)),
      manages: typeof manager !== 'string',
      topics: POST_TOPICS.map(topicView),
      posts: world.media.posts
        .filter((p) => p.groupId === group?.id)
        .reverse()
        .map(({ groupId: _group, authorId: by, params, ...p }) => ({
          ...p,
          params: { ...params },
          author: nameOf(world, by) ?? '',
        })),
    },
    statements: {
      speaks: typeof speaker !== 'string',
      subjects: STATEMENT_SUBJECTS.map(subjectView),
      worth: group ? moodOf(statementWorth(world, data, group), moods) : 'low',
      list: world.media.statements
        .filter((s) => s.groupId === group?.id)
        .reverse()
        .map(({ groupId: _group, authorId: by, refId: _ref, params, ...s }) => ({
          ...s,
          params: { ...params },
          author: nameOf(world, by) ?? '',
        })),
    },
    crisis: crisis && { since: crisis.since, until: crisis.until, fromPost: crisis.postId !== null },
    press: pressOf(world, data),
  };
}
