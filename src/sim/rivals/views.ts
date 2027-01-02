/**
 * View model of the «Tifoserie» screen (sez. 14, 26): every pair of fanbases worth showing,
 * with its history, and the latest changes of type in Italy. Read only, no RNG.
 */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Ideology } from '@/data/schemas/people';
import { clubRef, type ClubRef } from '@/sim/football/views';
import type { HonourWord } from '@/data/schemas/honourBalance';
import { honourOf, honourWord, leadingGroup } from '@/sim/group/honour';
import { getRivalry } from './relations';
import {
  actingGroup,
  answerFactors,
  answerOdds,
  answerTerms,
  boardLeaning,
  isFriend,
  shareFor,
  sidedFanbases,
  tieAuthority,
  tieBlock,
  tieConflict,
  tieErrorKey,
  tieProposer,
  type TieProposal,
} from './ties';
import { pairKey } from '@/sim/members/relations';
import { truceWith } from './truces';
import type { RivalryEventKind, RivalryType, TieAction, TieFactorKey, TieMood } from './types';

/** Latest changes of type listed by the screen. */
const MAX_CHANGES = 20;

export interface FanbaseSideView {
  club: ClubRef;
  /** Members of every group of the curva. */
  numbers: number;
  ideology: Ideology | null;
  /** What is said of the group that leads their curva. Label: honourUi.word.<word>. */
  honour: HonourWord;
}

export interface RivalryEpisodeView {
  date: GameDate;
  /** Label: rivalry.event.<kind>. */
  kind: RivalryEventKind;
  delta: number;
  /** The episode changed the type of the relation. */
  change: { from: RivalryType; to: RivalryType } | null;
}

/** What our curva can do about a tie of ours. */
export interface TieActionView {
  action: TieAction;
  /** null = the protagonist can do it now, else the i18n key of the reason (error.rivals.<key>). */
  blockedKey: string | null;
  /** true: the protagonist is the leader and decides alone. false: the board votes. */
  alone: boolean;
  /** How the board leans (also when the leader decides alone: who is against will resent it). */
  board: TieMood;
  /** How likely they are to accept. null for a break. */
  answer: TieMood | null;
  /** Reasons behind `answer`, the heaviest first. Empty for a break. */
  factors: { key: TieFactorKey; good: boolean; clubs: ClubRef[] }[];
  /** Fanbases whose relation with us gets worse. */
  worsens: ClubRef[];
}

export interface TieView {
  /** twin for a neutral or friendly pair, break for a friendly or twinned one. Empty for rivals. */
  actions: TieActionView[];
  /** Motion in progress about this very pair. */
  pending: { action: TieAction; stage: 'vote' | 'answer'; dueOn: GameDate } | null;
}

export interface FanbasePairView {
  /** pairKey(a, b): stable id of the row. */
  key: string;
  /** Own pairs: `a` is the followed club. Others: alphabetical by name. */
  a: FanbaseSideView;
  b: FanbaseSideView;
  own: boolean;
  value: number;
  type: RivalryType;
  /** Newest first. */
  history: RivalryEpisodeView[];
  /** Own pairs only. */
  tie: TieView | null;
  /** Own pairs only: the truce in force, its last day. */
  truceUntil?: GameDate;
}

export interface RivalryChangeView {
  key: string;
  date: GameDate;
  a: ClubRef;
  b: ClubRef;
  own: boolean;
  from: RivalryType;
  to: RivalryType;
}

export interface FanbasesView {
  followedClubId: string;
  /** Pairs that are not neutral or that have a history. From the best relation to the worst. */
  pairs: FanbasePairView[];
  /** Newest first. */
  changes: RivalryChangeView[];
}

function side(world: World, data: GameData, clubId: string): FanbaseSideView {
  const aggregate = world.fanbases[clubId]?.aggregate;
  return {
    club: clubRef(data, clubId),
    numbers: aggregate?.numbers ?? 0,
    ideology: aggregate ? { ...aggregate.ideology } : null,
    honour: honourWord(data, honourOf(data, leadingGroup(world, clubId))),
  };
}

function moodOf(data: GameData, share: number): TieMood {
  const { low, high } = data.balance.rivals.twinning.moods;
  return share < low ? 'low' : share < high ? 'medium' : 'high';
}

/** Who cannot propose reads the chances of whoever would do it for the group. */
function likelyProposal(world: World, action: TieAction, clubId: string): TieProposal {
  const group = actingGroup(world);
  return { action, clubId, groupId: group?.id ?? '', proposerId: (group && tieProposer(group)) ?? '' };
}

function tieAction(world: World, data: GameData, action: TieAction, clubId: string): TieActionView {
  const me = world.protagonistId;
  const authority = tieAuthority(world, data);
  const denied = typeof authority === 'string';
  const alone = !denied && authority.alone;
  const proposal = denied
    ? likelyProposal(world, action, clubId)
    : { action, clubId, groupId: authority.group.id, proposerId: me };
  const blocked = denied ? authority : tieBlock(world, data, action, clubId);
  // The mood is the others': his own ballot counts only when the board votes his motion.
  const leaveOut = alone || proposal.proposerId !== me ? me : null;
  const view: TieActionView = {
    action,
    blockedKey: blocked && tieErrorKey(blocked),
    alone,
    board: moodOf(data, shareFor(boardLeaning(world, data, proposal), leaveOut)),
    answer: null,
    factors: [],
    worsens: [],
  };
  if (action === 'break') return view;
  const terms = answerTerms(world, data, proposal);
  view.answer = moodOf(data, answerOdds(world, data, proposal));
  view.factors = answerFactors(data, terms).map((key) => ({
    key,
    good: terms[key] > 0,
    clubs: key === 'conflict' ? tieConflict(world, data, clubId).clubs.map((id) => clubRef(data, id)) : [],
  }));
  view.worsens = sidedFanbases(world, data, clubId).map(({ id }) => clubRef(data, id));
  return view;
}

function tieView(world: World, data: GameData, clubId: string, type: RivalryType): TieView {
  const actions: TieAction[] = [];
  if (type === 'neutral' || type === 'friendly') actions.push('twin');
  if (isFriend(type)) actions.push('break');
  const motion = world.diplomacy?.motion;
  return {
    actions: actions.map((action) => tieAction(world, data, action, clubId)),
    pending: motion?.clubId === clubId ? { action: motion.action, stage: motion.stage, dueOn: motion.dueOn } : null,
  };
}

export function getFanbases(world: World, data: GameData): FanbasesView {
  const mine = world.followedClubId;
  const sides = Object.keys(world.clubs)
    .map((id) => side(world, data, id))
    .sort((x, y) => (x.club.name < y.club.name ? -1 : 1));
  // The followed club first: it is always side `a` of its pairs.
  sides.sort((x, y) => Number(y.club.id === mine) - Number(x.club.id === mine));

  const pairs: FanbasePairView[] = [];
  sides.forEach((a, i) => {
    for (const b of sides.slice(i + 1)) {
      const key = pairKey(a.club.id, b.club.id);
      const { value, type } = getRivalry(world, data, a.club.id, b.club.id);
      const history = world.rivalries[key]?.history ?? [];
      if (type === 'neutral' && history.length === 0) continue;
      pairs.push({
        key,
        a,
        b,
        own: a.club.id === mine,
        // Towards 0: the thresholds are whole numbers, so the value shown never contradicts the type.
        value: Math.trunc(value) || 0,
        type,
        history: history
          .map((h) => ({ date: h.date, kind: h.kind, delta: h.delta, change: h.change ? { ...h.change } : null }))
          .reverse(),
        tie: a.club.id === mine ? tieView(world, data, b.club.id, type) : null,
        ...(a.club.id === mine && truceWith(world, b.club.id) && { truceUntil: world.truces!.active!.until }),
      });
    }
  });
  pairs.sort((x, y) => y.value - x.value);

  const changes = pairs
    .flatMap(({ key, a, b, own, history }) =>
      history.flatMap(({ date, change }) => (change ? [{ key, date, a: a.club, b: b.club, own, ...change }] : [])),
    )
    .sort((x, y) => (x.date === y.date ? 0 : x.date < y.date ? 1 : -1))
    .slice(0, MAX_CHANGES);

  return { followedClubId: mine, pairs, changes };
}
