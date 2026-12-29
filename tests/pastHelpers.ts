/** A career with a past: what the conditions `past`, `event`, `flag` and `tenure` look back at (M10, block E). */
import { addDays } from '@/core/date';
import type { EventDef, PastFact } from '@/data/schemas/events';
import { setCurvaRelation } from '@/sim/curva/relations';
import { curvaState } from '@/sim/curva/state';
import { prepareEvent } from '@/sim/events/engine';
import { followedGroups } from '@/sim/curva/queries';
import { removeMemberFromGroup } from '@/sim/group/membership';
import { getProtagonist } from '@/sim/members/people';
import { memberLevel } from '@/sim/career/roles';
import { storedRivalriesOf } from '@/sim/rivals/relations';
import type { RivalryType } from '@/sim/rivals/types';
import type { TestContext } from './helpers';
import { together } from './partnerHelpers';

/** Makes it happen `days` ago. The protagonist is in a group. */
export function happened(ctx: TestContext, fact: PastFact, days = 600): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const group = world.groups[p.groupId!]!;
  const club = world.followedClubId;
  const on = addDays(world.date, -days);
  // Any pair of ours that the world keeps.
  const [other, pair] = storedRivalriesOf(world, club)[0]!;
  switch (fact) {
    case 'motionWon':
    case 'motionLost':
      p.career.motions.push({ groupId: group.id, leaderId: 'm-gone', leader: 'Ivo Serra', season: 2030, votedOn: on, won: fact === 'motionWon', yes: 60, no: 40 });
      return;
    case 'promoted':
    case 'relegated': {
      const move = { clubId: club, from: 'a', to: 'b', via: 'direct' as const };
      // Closed on the last day of June before that date.
      const year = +on.slice(0, 4) - (on.slice(5) < '06-30' ? 1 : 0);
      world.football.history.push({ season: year - 1, tables: [], cupWinnerId: null, cupRunnerUpId: null, promoted: [], relegated: [], [fact]: [move] });
      return;
    }
    case 'pezzaGone':
      group.historicBanner = { state: 'captured', holder: null, since: on };
      return;
    case 'pezzaTaken':
      group.capturedBanners.push({ fromClubId: other, fromGroupId: 'g-theirs', groupName: 'Vecchia Guardia', capturedOn: on });
      return;
    case 'tieMade':
    case 'tieBroken': {
      const change: { from: RivalryType; to: RivalryType } = fact === 'tieMade' ? { from: 'friendly', to: 'twinned' } : { from: 'twinned', to: 'neutral' };
      pair.history.push({ date: on, kind: fact === 'tieMade' ? 'pact' : 'breakup', delta: 0, change } as never);
      return;
    }
    case 'daspo':
      p.legalRecord.push({ id: 'lc-old', kind: 'daspo', openedOn: on, status: 'closed', months: 12 });
      return;
    case 'expelled':
    case 'retired':
    case 'quit': {
      const gone = group.memberIds.filter((id) => id !== p.id && memberLevel(data, world.members[id]!) === 1).at(-2)!;
      removeMemberFromGroup(ctx, gone, fact);
      world.formerMembers!.at(-1)!.leftOn = on;
      return;
    }
    case 'groupGoalReached':
    case 'groupGoalMissed':
      world.goals.groupHistory.push({ goalId: 'group-presence', outcome: fact === 'groupGoalReached' ? 'reached' : 'failed', season: 2030, closedOn: on, value: 1, target: 1, roleId: null, groupId: group.id, params: {} });
  }
}

/** A career in which that decision has its reasons: what it looks back at has happened, the group is big, the neighbours are there. */
export function withReasons(ctx: TestContext, def: EventDef): void {
  const { world, data } = ctx;
  const p = getProtagonist(world);
  const group = world.groups[p.groupId!]!;
  const others = followedGroups(world).filter((g) => g.id !== group.id);
  for (const c of def.conditions) {
    // As soon as it opens: some are not for later.
    if (c.type === 'daysPlayed' && c.min) p.career.startedOn = addDays(world.date, -c.min - 30);
    const ago = c.type === 'past' ? Math.round(365.25 * ((c.minYears ?? 0) + 0.3)) : 0;
    if (c.type === 'past') happened(ctx, c.fact, ago);
    // And at the end of the next season too, for who is asked about it in the summer.
    if (c.type === 'past' && (c.fact === 'promoted' || c.fact === 'relegated')) happened(ctx, c.fact, ago - 365);
    if (c.type === 'event' && c.fired) world.events.history[c.id] = { count: 1, lastFired: addDays(world.date, -(c.minDays ?? 1) - 5) };
    if (c.type === 'flag' && c.set) world.flags[c.key] = 1;
    if (c.type === 'tenure') p.career.roleHistory = p.career.roleHistory.map((s) => (s.to === null ? { ...s, from: addDays(world.date, -3600) } : s));
    if (c.type === 'stat' && c.key === 'groupPeople') group.baseMembers = Math.max(group.baseMembers, 260);
    // First in the curva, with the others behind.
    if ((c.type === 'hegemony' && c.value) || (c.type === 'curvaGroup' && c.pick === 'challenger')) {
      world.fanbases[world.followedClubId]!.hegemonGroupId = group.id;
      group.stats.respect = 100;
    }
    if (c.type === 'curvaGroup' && c.pick === 'falling' && others[0]) curvaState(world).phases[others[0].id] = { kind: 'fall', cause: 'aging', since: world.date, until: addDays(world.date, 400) };
    if (c.type === 'partner') together({ world }, 'partner').personalLife.since = addDays(world.date, -1500);
    if (c.type === 'curvaGroup' && c.pick !== 'pair' && others[0]) setCurvaRelation(world, data, world.followedClubId, group.id, others[0].id, c.pick === 'tense' ? -70 : 80);
    if (c.type === 'rivalry' && c.with === 'friend') Object.assign(storedRivalriesOf(world, world.followedClubId)[0]![1], { type: 'friendly', value: 60 });
    if (c.type === 'hq' && group.hq) group.hq.level = c.levels?.[0] ?? group.hq.level;
  }
  // A job in the group that asks for years: who has it has them.
  for (const sel of Object.values(def.actors))
    for (const id of (sel.roles ?? []).flatMap((r) => group.roles[r] ?? [])) world.members[id]!.yearsInGroup = Math.max(world.members[id]!.yearsInGroup, sel.minYears ?? 0);
  // The same for who has been in the group for years, whatever they do there.
  for (const sel of Object.values(def.actors))
    if ((sel.minYears ?? 0) > 8 && !sel.roles)
      for (const id of group.memberIds.filter((m) => m !== p.id && memberLevel(data, world.members[m]!) >= (sel.minLevel ?? 1)).slice(0, 3))
        world.members[id]!.yearsInGroup = Math.max(world.members[id]!.yearsInGroup, sel.minYears!);
  // Some months, some days before a match: the first day that will do.
  if (def.phase !== 'chain')
    for (let i = 0; i < 365 && !prepareEvent(ctx, def); i++) {
      ctx.setDate(addDays(world.date, 1));
      if (p.career.lastMatch) p.career.lastMatch.date = world.date;
    }
}
