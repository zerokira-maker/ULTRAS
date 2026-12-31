/** View model of the vote of no confidence (worker query getMotion). Read-only. */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { groupLeaderId, memberInfluence } from '@/sim/group/queries';
import { fullName, getProtagonist } from '@/sim/members/people';
import { motionBlockers, motionChance, motionSupport, type MotionBlocker, type MotionChance } from './motion';
import { memberLevel } from './roles';
import type { MotionRecord } from './types';
import type { PersonRef } from './views';

export interface MotionView {
  leader: PersonRef;
  /** Empty: he can ask for the vote now. */
  blockers: MotionBlocker[];
  /** What it takes, for the texts of the blockers. */
  requires: { respect: number; years: number };
  chance: MotionChance;
  /** The ones who count most, and are sure enough. */
  withYou: PersonRef[];
  against: PersonRef[];
  /** Day of the vote, null: none has been called. */
  voteOn: GameDate | null;
  voteAfterDays: number;
  /** Newest first. */
  history: MotionRecord[];
}

/** Null below the board, for who leads the group and where there is nobody to vote out. */
export function getMotion(world: World, data: GameData): MotionView | null {
  const p = getProtagonist(world);
  const cfg = data.balance.career.motion;
  const group = p.groupId ? world.groups[p.groupId] : undefined;
  const leaderId = group ? groupLeaderId(group) : null;
  const leader = leaderId ? world.members[leaderId] : undefined;
  if (!group || !leader || leader.id === p.id || memberLevel(data, p) < cfg.minLevel) return null;
  const { share, voters } = motionSupport(world, data, group, leader.id);
  const ref = (id: string): PersonRef => ({ id, name: fullName(world.members[id]!), gender: world.members[id]!.gender, age: world.members[id]!.age });
  const sure = (yes: (v: number) => boolean): PersonRef[] =>
    voters
      .filter((v) => yes(v.yes))
      .sort((a, b) => memberInfluence(data, world.members[b.id]!) - memberInfluence(data, world.members[a.id]!))
      .slice(0, cfg.shown)
      .map((v) => ref(v.id));
  const { requires } = data.content.roles.roles.find((r) => r.id === 'group-leader')!;
  return {
    leader: ref(leader.id),
    blockers: motionBlockers(world, data),
    requires: { respect: requires.minRespect, years: Math.ceil(requires.minDaysInGroup / 365) },
    chance: motionChance(data, share),
    withYou: sure((v) => v >= cfg.sure),
    against: sure((v) => v <= 1 - cfg.sure),
    voteOn: p.career.motion?.voteOn ?? null,
    voteAfterDays: cfg.voteAfterDays,
    history: [...p.career.motions].reverse(),
  };
}
