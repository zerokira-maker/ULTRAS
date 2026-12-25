/**
 * View model of the society screen (sez. 15, 26 no. 13). Read only, no RNG. Squad, standings and
 * results of the club stay in its page (sim/football/queries.ts getClub).
 */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { REQUEST_KINDS, type CampaignTarget, type RequestKind } from '@/data/schemas/clubBalance';
import { moodOf } from '@/sim/curva/common';
import { followedGroups } from '@/sim/curva/queries';
import { clubState, findMatch } from '@/sim/football/state';
import { clubRef, type ClubRef } from '@/sim/football/views';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { getProtagonist } from '@/sim/members/people';
import { confiscationChance } from '@/sim/support/banners';
import { clubApproval } from '@/sim/support/choreography';
import { clubRelation } from '@/sim/support/planBase';
import { agreementsOf, clubAuthorizes, gateFactor, seasonStart } from './agreements';
import { campaignBlock, campaignNeed, endBlock, isStale, picketBlock, targetName } from './campaign';
import { closureBlock } from './closure';
import { requestBlock, requestOdds, talkBlock, talkOdds } from './requests';
import { freshAffairs, nameOf } from './state';
import type { ClosureChoice, ClubEpisode, ClubMood } from './types';
import { clubErrorKey, clubGroup, leaderOf, speakerOf, type ClubError } from './who';

export interface ClubPersonView {
  name: string;
  age: number;
  /** Date of appointment; null: unknown (presidents of older saves). */
  since: GameDate | null;
}

export interface GroupStandingView {
  groupId: string;
  name: string;
  own: boolean;
  /** -100..100 */
  relation: number;
}

export interface RequestView {
  kind: RequestKind;
  /** active: agreement in force until `date`; waiting: answer due by `date`; null: neither. */
  state: 'active' | 'waiting' | null;
  date: GameDate | null;
  /** null = can be asked now, else the i18n key of the reason (error.club.<key>). Null while active or waiting. */
  blockedKey: string | null;
  chance: ClubMood;
}

export interface CampaignView {
  /** The campaign in force, or the one the board is voting. */
  current: {
    target: CampaignTarget;
    /** Name of the coach or the president contested. */
    name: string;
    stage: 'vote' | 'on';
    since: GameDate;
    group: string;
    /** 0-100, whole. */
    pressure: number;
    /** How far results give reason to it: decides whether the club listens. */
    need: ClubMood;
    stale: boolean;
  } | null;
  /** null = can be started now. Same reason for both targets. */
  startBlockedKey: string | null;
  /** null = can be ended now. */
  endBlockedKey: string | null;
  picketBlockedKey: string | null;
  /** What results say today, for who is thinking about it. */
  need: ClubMood;
}

export interface ClosureView {
  /** null: next season's first home match, not drawn yet. */
  match: { id: string; date: GameDate; opponent: ClubRef } | null;
  left: number;
  choice: ClosureChoice | null;
  /** The protagonist decides for his group, today (not on the day of the match). */
  yours: boolean;
}

export interface ClubAffairsView {
  club: ClubRef;
  president: ClubPersonView;
  coach: ClubPersonView;
  slo: ClubPersonView & { openness: ClubMood };
  /** Our group first, then by relation. Empty curva: []. */
  groups: GroupStandingView[];
  /** Effects of the relation today, for our group; null without a group. */
  effects: { permits: ClubMood; gate: ClubMood } | null;
  /** The protagonist can speak for the group with the SLO (requests, talk). */
  speaks: boolean;
  /** He decides campaigns and pickets. */
  leads: boolean;
  requests: RequestView[];
  talk: { blockedKey: string | null; chance: ClubMood };
  campaign: CampaignView;
  sanctions: {
    /** This season. */
    fines: number;
    total: number;
    closures: number;
    /** Newest first, this season: euro, or null for a closure. */
    list: { id: string; date: GameDate; amount: number | null }[];
  };
  closure: ClosureView | null;
  /** Newest first. */
  story: ClubEpisode[];
}

/** What the relation of today is worth: authorizations, and banners against the club at the gate. */
function effectsOf(world: World, data: GameData, groupId: string): NonNullable<ClubAffairsView['effects']> {
  const relation = clubRelation(world, groupId);
  const { authorization } = data.balance.matchday.choreography;
  const approved = clubAuthorizes(world) ? 1 : clubApproval(authorization, relation);
  const { hintHigh, hintMedium } = data.balance.matchday.banners;
  const heat = world.groups[groupId]?.stats.heat ?? 0;
  const stopped = confiscationChance(data, 'club', heat, relation, 1, false) * gateFactor(world, data);
  return {
    permits: moodOf(approved, data.balance.club.requests.moods),
    gate: stopped >= hintHigh ? 'low' : stopped >= hintMedium ? 'medium' : 'high',
  };
}

export function getClubAffairs(world: World, data: GameData): ClubAffairsView {
  const { moods } = data.balance.club.requests;
  const affairs = world.clubAffairs ?? freshAffairs(world, data);
  const club = clubState(world, world.followedClubId);
  const group = clubGroup(world);
  const speaker = speakerOf(world, data);
  const leader = leaderOf(world, data);
  const p = getProtagonist(world);
  const blockedBy = (who: Group | ClubError, block: (g: Group) => ClubError | null): string | null => {
    const error = typeof who === 'string' ? who : block(who);
    return error && clubErrorKey(error);
  };
  // Who cannot speak sees the odds of who does it for the group.
  const speakerId = typeof speaker === 'string' ? ((group && groupLeaderId(group)) ?? p.id) : p.id;

  const requests = REQUEST_KINDS.map((kind): RequestView => {
    const active = agreementsOf(world, group?.id).find((a) => a.kind === kind);
    const waiting = affairs.request?.kind === kind && affairs.request.groupId === group?.id ? affairs.request : null;
    return {
      kind,
      state: active ? 'active' : waiting ? 'waiting' : null,
      date: active?.until ?? waiting?.dueOn ?? null,
      blockedKey: active || waiting ? null : blockedBy(speaker, (g) => requestBlock(world, g.id, kind)),
      chance: group ? moodOf(requestOdds(world, data, kind, group.id, speakerId), moods) : 'low',
    };
  });

  const c = affairs.campaign;
  const need = moodOf(campaignNeed(world, data), moods);
  const season = club.sanctions.filter((s) => s.date >= seasonStart(world, data)).reverse();
  const fines = season.filter((s) => s.kind === 'fine');
  const closure = affairs.closure;
  const match = closure?.matchId ? findMatch(world, closure.matchId)?.match : undefined;

  return {
    club: clubRef(data, club.id),
    president: { name: nameOf(club.president), age: club.president.age, since: club.president.appointedOn ?? null },
    coach: { name: nameOf(club.coach), age: club.coach.age, since: club.coach.appointedOn },
    slo: {
      name: nameOf(affairs.slo),
      age: affairs.slo.age,
      since: affairs.slo.since,
      openness: moodOf(affairs.slo.openness / data.balance.football.attributeScale.max, moods),
    },
    groups: followedGroups(world)
      .map((g) => ({ groupId: g.id, name: g.name, own: g.id === group?.id, relation: Math.round(clubRelation(world, g.id)) }))
      .sort((a, b) => Number(b.own) - Number(a.own) || b.relation - a.relation || (a.groupId < b.groupId ? -1 : 1)),
    effects: group ? effectsOf(world, data, group.id) : null,
    speaks: typeof speaker !== 'string',
    leads: typeof leader !== 'string',
    requests,
    talk: {
      blockedKey: blockedBy(speaker, (g) => talkBlock(world, data, g.id)),
      chance: group ? moodOf(talkOdds(world, data, group.id, speakerId), moods) : 'low',
    },
    campaign: {
      current: c && {
        target: c.target,
        name: targetName(world, c.target),
        stage: c.stage,
        since: c.since,
        group: world.groups[c.groupId]?.name ?? '',
        pressure: Math.round(c.pressure),
        need,
        stale: c.stage === 'on' && isStale(world, data, c),
      },
      startBlockedKey: blockedBy(leader, () => campaignBlock(world, data)),
      endBlockedKey: blockedBy(leader, (g) => endBlock(world, g.id)),
      picketBlockedKey: blockedBy(leader, (g) => picketBlock(world, g.id)),
      need,
    },
    sanctions: {
      fines: fines.length,
      total: fines.reduce((sum, s) => sum + s.amount, 0),
      closures: season.length - fines.length,
      list: season.map((s) => ({ id: s.id, date: s.date, amount: s.kind === 'fine' ? s.amount : null })),
    },
    closure: closure && {
      match: match ? { id: match.id, date: match.date, opponent: clubRef(data, match.away) } : null,
      left: closure.left,
      choice: closure.choice,
      yours: typeof leader !== 'string' && closureBlock(world) === null,
    },
    story: [...affairs.story].reverse(),
  };
}
