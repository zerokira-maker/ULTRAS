/** State of media and social (sez. 23): world.media. Rules and formulas: src/data/schemas/mediaBalance.ts. */
import type { GameDate } from '@/core/date';
import type { ID, TextParams } from '@/core/world';
import type { PostTone, PostTopic, StatementStance, StatementSubject } from '@/data/schemas/mediaBalance';

/** What a news item says of our group: -1 critical, 0 neutral, 1 favourable. */
export type NewsTone = -1 | 0 | 1;

export interface GroupSocial {
  /** Whole people. */
  followers: number;
  /** Month ends, oldest first. */
  history: { date: GameDate; followers: number }[];
  /** Highest milestone already passed (0: none). */
  milestone: number;
}

export type PostResult = 'good' | 'viral' | 'crisis';

export interface SocialPost {
  id: ID;
  date: GameDate;
  groupId: ID;
  authorId: ID;
  topic: PostTopic;
  tone: PostTone;
  /** Resolved i18n key. */
  textKey: string;
  params: TextParams;
  result: PostResult;
  /** Followers won (or lost) that day. */
  followers: number;
}

export interface Statement {
  id: ID;
  date: GameDate;
  groupId: ID;
  authorId: ID;
  subject: StatementSubject;
  stance: StatementStance;
  titleKey: string;
  bodyKey: string;
  params: TextParams;
  /** What it answers: clash, sanction, match of the trip, day the crisis began. Null: on the club. */
  refId: ID | null;
}

export interface MediaCrisis {
  groupId: ID;
  since: GameDate;
  /** Day it dies down by itself. */
  until: GameDate;
  /** Null: not from a post of ours (a leak, an event). */
  postId: ID | null;
}

export interface MediaState {
  /** Groups of the followed curva. A group without an entry gets one on the next day start. */
  social: Record<ID, GroupSocial>;
  /** Of our group, oldest first. */
  posts: SocialPost[];
  statements: Statement[];
  crisis: MediaCrisis | null;
  /** Last crisis over: no new one from a post before crisis.restDays. */
  crisisEndedOn: GameDate | null;
}
