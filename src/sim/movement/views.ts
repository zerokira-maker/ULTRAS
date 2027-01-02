/** View model of the national campaign (curva screen, match plan). Read only, no RNG. */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { MovementCause } from '@/data/schemas/movementBalance';
import { fanbaseNumbers } from '@/sim/clashes/power';
import { clubRef, type ClubRef } from '@/sim/football/views';
import { groupRunBy, protagonistLeads } from '@/sim/group/queries';
import { boardLean, causesNow, movementBlock, movementErrorKey, type LeaningVoter } from './rules';
import type { MovementEnd } from './types';

/** Said in words: movementUi.word.<word> (balance movement.words). */
export type MovementWord = 'low' | 'medium' | 'high';

/** Curve named by the screen, the largest first. */
const MAX_NAMES = 6;

export interface MovementView {
  current: {
    stage: 'vote' | 'on';
    cause: MovementCause;
    group: string;
    since: GameDate;
    until: GameDate;
    /** Other fanbases in it: how many, out of how many, and the largest. */
    joined: number;
    others: number;
    names: ClubRef[];
    /** Other groups of our curva. */
    groups: string[];
    pressure: MovementWord;
    wear: MovementWord;
    /** null = the protagonist can stop it now, else the key of the reason. */
    withdrawBlockedKey: string | null;
  } | null;
  /** What could be started, and how the board leans. Empty when he has no say in it: startBlockedKey tells why. */
  starts: { cause: MovementCause; board: MovementWord }[];
  alone: boolean;
  /** null = one of `starts` can be started now. */
  startBlockedKey: string | null;
  last: { cause: MovementCause; outcome: MovementEnd; on: GameDate } | null;
}

const wordOf = (data: GameData, v: number): MovementWord => {
  const { medium, high } = data.balance.movement.words;
  return v >= high ? 'high' : v >= medium ? 'medium' : 'low';
};

/** In halves of the board: under a half, up to three quarters, more. */
const moodOf = (voters: LeaningVoter[], me: string): MovementWord => {
  const list = voters.filter((v) => v.id !== me);
  const share = list.length === 0 ? 1 : list.filter((v) => v.utility >= 0).length / list.length;
  return share < 0.5 ? 'low' : share < 0.75 ? 'medium' : 'high';
};

export function getMovement(world: World, data: GameData): MovementView {
  const m = world.movement?.campaign;
  const who = groupRunBy(world, data, 'movement');
  const denied = typeof who === 'string';
  const block = denied ? who : movementBlock(world, data);
  const me = world.protagonistId;
  const board = denied ? 'low' : moodOf(boardLean(world, data, who, me), me);
  const clubs = Object.keys(world.clubs).filter((id) => id !== world.followedClubId && fanbaseNumbers(world, id) > 0);
  return {
    current:
      m && m.stage !== 'idea'
        ? {
            stage: m.stage,
            cause: m.cause,
            group: world.groups[m.groupId]?.name ?? '',
            since: m.since,
            until: m.dueOn,
            joined: m.joined.length,
            others: clubs.length,
            names: [...m.joined].sort((a, b) => fanbaseNumbers(world, b) - fanbaseNumbers(world, a) || (a < b ? -1 : 1)).slice(0, MAX_NAMES).map((id) => clubRef(data, id)),
            groups: m.groups.flatMap((id) => world.groups[id]?.name ?? []),
            pressure: wordOf(data, m.pressure),
            wear: wordOf(data, m.wear),
            withdrawBlockedKey: m.stage === 'on' && !denied && who.id === m.groupId && protagonistLeads(world, data, m.groupId) ? null : movementErrorKey('leaderOnly'),
          }
        : null,
    starts: denied || (m && m.stage !== 'idea') ? [] : causesNow(world, data).map(({ cause }) => ({ cause, board })),
    alone: !denied && protagonistLeads(world, data, who.id),
    // Whoever has no say, in a group or not, reads who has it.
    startBlockedKey: block && movementErrorKey(denied ? 'role' : block),
    last: world.movement?.last ? { ...world.movement.last } : null,
  };
}
