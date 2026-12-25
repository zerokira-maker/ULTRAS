/**
 * View model of the life of our curva (sez. 13, 26): trend of every group, what the curva can
 * decide together, mediation, story. Groups and relations themselves: getCurvaView (sim/group/views.ts).
 * Read only, no RNG.
 */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { COMMON_KINDS, type CommonKind } from '@/data/schemas/curvaBalance';
import { clubRef, type ClubRef } from '@/sim/football/views';
import {
  commonBlock,
  commonLeaning,
  commonMatch,
  curvaErrorKey,
  curvaVoice,
  inConflict,
  moodOf,
  ownGroup,
} from './common';
import { mediationBlock, mediationOdds } from './mediation';
import { followedGroups, isNpcGroup } from './queries';
import { getCurvaRelation } from './relations';
import { trendOf } from './trend';
import type { CurvaEpisode, CurvaMood, CurvaVoice, PhaseCause, PhaseKind } from './types';

export interface CurvaTrendView {
  groupId: string;
  /** null: the protagonist's group (its story is what happens to it) and groups without a phase yet. */
  phase: { kind: PhaseKind; cause: PhaseCause | null } | null;
  /** Change over the last `months` month ends. */
  respect: number;
  size: number;
  months: number;
}

/** A decision for the whole curva about the next match. */
export interface CommonOptionView {
  kind: CommonKind;
  /** null = can be proposed now, else the i18n key of the reason (error.curva.<key>). */
  blockedKey: string | null;
  /** How the other groups lean (also when the capo decides alone: who is against resents it). */
  mood: CurvaMood;
  /** Names of the groups that lean against it. */
  against: string[];
  /** Names of the groups in open conflict with ours: never in. */
  out: string[];
}

export interface CurvaTableView {
  /** Why his word counts; null: he has none, `options` say so in blockedKey (error.curva.role). */
  voice: CurvaVoice | null;
  match: { id: string; date: GameDate; home: boolean; opponent: ClubRef } | null;
  /** What makes sense for the match (home: choreography, away: trip). Empty without a match. */
  options: CommonOptionView[];
  /** Decision already taken (or being voted) for that match. Names, not ids. */
  decision: {
    kind: CommonKind;
    stage: 'vote' | 'approved' | 'rejected';
    group: string;
    joined: string[];
    dueOn: GameDate;
  } | null;
}

export interface MediationView {
  /** Group ids of a pair in tension or open conflict. */
  a: string;
  b: string;
  blockedKey: string | null;
  chance: CurvaMood;
}

export interface CurvaLifeView {
  trends: CurvaTrendView[];
  table: CurvaTableView;
  mediations: MediationView[];
  /** Newest first. */
  story: CurvaEpisode[];
}

/* ------------------------------------------------------------ builders */

function trends(world: World, data: GameData): CurvaTrendView[] {
  return followedGroups(world).map((g) => {
    const phase = isNpcGroup(world, g) ? world.curva?.phases[g.id] : undefined;
    return {
      groupId: g.id,
      phase: phase ? { kind: phase.kind, cause: phase.cause } : null,
      ...trendOf(world, data, g.id),
    };
  });
}

function option(world: World, data: GameData, kind: CommonKind): CommonOptionView {
  const blocked = commonBlock(world, data, kind);
  const group = ownGroup(world);
  const leaning = group ? commonLeaning(world, data, { kind, groupId: group.id, proposerId: world.protagonistId }) : [];
  const against = leaning.filter((l) => l.utility < 0).map((l) => l.group.name);
  const inFavour = leaning.length > 0 ? 1 - against.length / leaning.length : 0;
  return {
    kind,
    blockedKey: blocked ? curvaErrorKey(blocked) : null,
    mood: moodOf(inFavour, data.balance.curva.common.moods),
    against,
    out: group ? followedGroups(world).filter((g) => inConflict(world, g.id, group.id)).map((g) => g.name) : [],
  };
}

function table(world: World, data: GameData): CurvaTableView {
  const match = commonMatch(world, data, data.balance.curva.common.horizonDays);
  const c = world.curva?.common;
  const name = (id: string): string => world.groups[id]?.name ?? '';
  const kinds = COMMON_KINDS.filter((k) => k !== (match?.home ? 'trip' : 'choreography'));
  return {
    voice: curvaVoice(world),
    match: match && { id: match.matchId, date: match.date, home: match.home, opponent: clubRef(data, match.clubId) },
    options: match ? kinds.map((k) => option(world, data, k)) : [],
    decision:
      c && c.matchId === match?.matchId
        ? { kind: c.kind, stage: c.stage, group: name(c.groupId), joined: c.joined.map(name), dueOn: c.dueOn }
        : null,
  };
}

function mediations(world: World, data: GameData): MediationView[] {
  const ids = followedGroups(world).map((g) => g.id);
  const { moods } = data.balance.curva.mediation;
  return ids.flatMap((a, i) =>
    ids.slice(i + 1).flatMap((b) => {
      const type = getCurvaRelation(world, world.followedClubId, a, b)?.type;
      if (type !== 'tension' && type !== 'conflict') return [];
      const blocked = mediationBlock(world, a, b);
      const chance = moodOf(mediationOdds(world, data, a, b), moods);
      return [{ a, b, blockedKey: blocked ? curvaErrorKey(blocked) : null, chance }];
    }),
  );
}

/** Followed curva only. */
export function getCurvaLife(world: World, data: GameData): CurvaLifeView {
  return {
    trends: trends(world, data),
    table: table(world, data),
    mediations: mediations(world, data),
    story: [...(world.curva?.story ?? [])].reverse(),
  };
}
