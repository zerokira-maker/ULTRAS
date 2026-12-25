/**
 * The followed club as the curva sees it (sez. 15), stored in world.clubAffairs: who we talk to,
 * what we agreed, the campaign against coach or president, the closed sector.
 * Coach, president, sanctions and the relation with the groups stay in world.clubs (sim/football/types.ts).
 */
import type { GameDate } from '@/core/date';
import type { CampaignTarget, RequestKind } from '@/data/schemas/clubBalance';

type ID = string;

/** Supporter liaison officer: the club's voice with the curva. */
export interface Slo {
  id: ID;
  firstName: string;
  lastName: string;
  nationality: string;
  age: number;
  /** 1-20: how much he takes the side of the supporters inside the club. */
  openness: number;
  since: GameDate;
}

/** What the group got: valid until `until` included. Labels: society.request.<kind>. */
export interface Agreement {
  kind: RequestKind;
  groupId: ID;
  since: GameDate;
  until: GameDate;
}

export interface ClubRequest {
  kind: RequestKind;
  groupId: ID;
  /** Member who asked. */
  askedBy: ID;
  askedOn: GameDate;
  /** The answer comes on this day. */
  dueOn: GameDate;
}

/** Labels: society.target.<target>. */
export interface Campaign {
  target: CampaignTarget;
  groupId: ID;
  /** Leader who started it. */
  leaderId: ID;
  /** 'vote': the board votes and the protagonist's ballot is due by dueOn. */
  stage: 'vote' | 'on';
  since: GameDate;
  dueOn: GameDate;
  /** Last protest, banner against the club or picket. */
  lastActOn: GameDate;
  /** 0-100. */
  pressure: number;
}

export type ClosureChoice = 'outside' | 'home';

/** Sector closed by the sports judge: one entry until the match is played. */
export interface Closure {
  sanctionId: ID;
  /** Home match without the curva; null: not scheduled yet (end of the season). */
  matchId: ID | null;
  /** Matches still to serve, `matchId` included. */
  left: number;
  /** What the curva does that day; null: not decided yet. */
  choice: ClosureChoice | null;
  /** The protagonist goes with his group (outside only); null: he has not answered. */
  attends: boolean | null;
}

/** Labels: society.episode.<kind>. */
export const CLUB_EPISODES = [
  'agreed',
  'refused',
  'withdrawn',
  'talkGood',
  'talkBad',
  'campaign',
  'campaignOver',
  'coachGone',
  'presidentGone',
  'newPresident',
  'newSlo',
  'closure',
  'outside',
  'stayedHome',
] as const;
export type ClubEpisodeKind = (typeof CLUB_EPISODES)[number];

export interface ClubEpisode {
  date: GameDate;
  kind: ClubEpisodeKind;
  /** agreed, refused, withdrawn. */
  request?: RequestKind;
  /** campaign, campaignOver. */
  target?: CampaignTarget;
  /** Coach, president, SLO or opponent, as they were called that day. */
  name?: string;
}

/** world.clubAffairs. */
export interface ClubAffairs {
  slo: Slo;
  request: ClubRequest | null;
  agreements: Agreement[];
  /** No new request before this day. */
  nextRequestOn: GameDate | null;
  /** Refused kinds: not again before this day. */
  restUntil: Partial<Record<RequestKind, GameDate>>;
  nextTalkOn: GameDate | null;
  campaign: Campaign | null;
  nextCampaignOn: GameDate | null;
  nextPicketOn: GameDate | null;
  /** Days of the matches with a protest of our group, newest last (balance campaign.fatigue). */
  protests: GameDate[];
  closure: Closure | null;
  /** Newest last (balance keep.episodes). */
  story: ClubEpisode[];
}

/** Shown odds: never the numbers (sez. 24). */
export type ClubMood = 'low' | 'medium' | 'high';
