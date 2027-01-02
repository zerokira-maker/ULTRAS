/**
 * What has happened in this career (conditions `past` and `tenure`, M10): nothing is stored for it, it is read
 * from what the save keeps anyway (votes of no confidence, archive of the seasons, ties, record, cards of who left).
 * Those lists are cut to the last ones (episodes of a tie, cards of who left, votes, goals): in a long career something
 * from many years ago can be forgotten, so no high `minYears` without a `maxYears` in mind.
 */
import { DAYS_PER_YEAR, diffDays, type GameDate } from '@/core/date';
import { personParams } from '@/core/text';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, PastFact } from '@/data/schemas/events';
import { roleDef } from '@/sim/career/roles';
import { clubDef } from '@/sim/football/defs';
import { protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { storedRivalriesOf } from '@/sim/rivals/relations';

export type PastCondition = Extract<Condition, { type: 'past' }>;
export type TenureCondition = Extract<Condition, { type: 'tenure' }>;

/** Params a condition `past` or `honourReason`, an open call, a campaign and a truce give to the texts: a story keeps them to its end. */
export const PAST_PARAMS = ['former', 'former_g', 'pastClub', 'honourClub', 'callDay', 'callCost', 'cause', 'truceClub', 'truceUntil'] as const;

interface Episode {
  on: GameDate;
  params?: TextParams;
}

const years = (from: GameDate, to: GameDate): number => diffDays(from, to) / DAYS_PER_YEAR;

function episodes(world: World, data: GameData, fact: PastFact): Episode[] {
  const p = getProtagonist(world);
  const own = protagonistGroupId(world);
  const club = world.followedClubId;
  switch (fact) {
    case 'motionWon':
    case 'motionLost':
      return p.career.motions.filter((m) => m.groupId === own && m.won === (fact === 'motionWon')).map((m) => ({ on: m.votedOn }));
    case 'promoted':
    case 'relegated':
      // A season is closed on the last day of June.
      return world.football.history.filter((s) => s[fact].some((m) => m.clubId === club)).map((s) => ({ on: `${s.season + 1}-06-30` }));
    case 'pezzaGone': {
      const banner = own ? world.groups[own]?.historicBanner : undefined;
      return banner && banner.state !== 'held' && banner.since ? [{ on: banner.since }] : [];
    }
    case 'pezzaTaken':
      return (own ? (world.groups[own]?.capturedBanners ?? []).filter((b) => !b.burnedOn) : []).map((b) => ({ on: b.capturedOn, params: { pastClub: clubDef(data, b.fromClubId).name } }));
    case 'tieMade':
    case 'tieBroken':
      return storedRivalriesOf(world, club).flatMap(([other, r]) =>
        r.history
          // A broken tie that has been mended since is not broken.
          .filter((h) => (fact === 'tieMade' ? h.change?.to === 'twinned' : h.change?.from === 'twinned' && r.type !== 'twinned'))
          .map((h) => ({ on: h.date, params: { pastClub: clubDef(data, other).name } })),
      );
    case 'daspo':
      return p.legalRecord.filter((c) => c.kind === 'daspo').map((c) => ({ on: c.openedOn }));
    case 'expelled':
    case 'retired':
    case 'quit':
      return (world.formerMembers ?? [])
        // Who has come back is one of us again.
        .filter((f) => f.groupId === own && f.reason === fact && world.members[f.memberId]?.groupId !== own)
        .map((f) => ({ on: f.leftOn, params: personParams('former', f.name, f.gender) }));
    case 'groupGoalReached':
    case 'groupGoalMissed':
      return world.goals.groupHistory.filter((g) => g.groupId === own && g.outcome === (fact === 'groupGoalReached' ? 'reached' : 'failed')).map((g) => ({ on: g.closedOn }));
  }
}

/** The last time it happened, among those as far back as the condition asks; null: none. */
export function pastEpisode(world: World, data: GameData, c: PastCondition): Episode | null {
  let last: Episode | null = null;
  for (const e of episodes(world, data, c.fact)) {
    const ago = years(e.on, world.date);
    if (ago < (c.minYears ?? 0) || (c.maxYears !== undefined && ago > c.maxYears)) continue;
    if (!last || e.on > last.on) last = e;
  }
  return last;
}

/** Years he has spent with a role of that level or more, or with one of those roles: every day counts once. */
export function yearsHeld(world: World, data: GameData, c: Pick<TenureCondition, 'level' | 'roles'>): number {
  const spells = getProtagonist(world)
    .career.roleHistory.filter((s) => (c.roles ? c.roles.includes(s.roleId) : roleDef(data, s.roleId).level >= (c.level ?? 0)))
    .map((s) => ({ from: s.from, to: s.to ?? world.date }))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  let days = 0;
  let until: GameDate | null = null;
  for (const { from, to } of spells) {
    const start = until !== null && until > from ? until : from;
    if (to > start) days += diffDays(start, to);
    if (until === null || to > until) until = to;
  }
  return days / DAYS_PER_YEAR;
}
