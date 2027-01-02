/**
 * Thefts among the other fanbases and the groups born where one has ended.
 *   thefts(ctx)    day end: the pairs that played a league match today, neither side ours. Burned at once.
 *   rebirths(ctx)  day end: the new groups that are due
 * Our curva is not here: its pezze are only at stake in its clashes. Lots only.
 */
import { year } from '@/core/date';
import { lotKey } from '@/core/lots';
import { Rng } from '@/core/rng';
import type { SimContext } from '@/core/system';
import { createAggregateGroup } from '@/sim/curva/create';
import { pickName } from '@/sim/curva/generate';
import { refreshFanbaseAggregate, updateHegemony } from '@/sim/curva/hegemony';
import type { AggregateGroup } from '@/sim/curva/types';
import { clubDef, hasClub } from '@/sim/football/defs';
import { clamp, lot } from '@/sim/football/math';
import { allTables } from '@/sim/football/state';
import { seasonStart } from '@/sim/club/agreements';
import { inheritHonour } from '@/sim/group/honour';
import { changeRivalry, getRivalry } from '@/sim/rivals/relations';
import { setFire, theftParams } from './burn';
import { allThefts, recordTheft } from './store';
import { tellBorn, tellTheft } from './tell';

/** Pairs of today's league matches without our fanbase, home side first. */
function pairsOfToday(ctx: SimContext): { home: string; away: string }[] {
  const { world, data } = ctx;
  const us = world.followedClubId;
  const out: { home: string; away: string }[] = [];
  for (const table of allTables(world))
    for (const round of table.rounds)
      for (const m of round.matches)
        if (m.date === world.date && m.result && m.home !== us && m.away !== us && hasClub(data, m.home) && hasClub(data, m.away))
          out.push({ home: m.home, away: m.away });
  return out.sort((a, b) => (a.home < b.home ? -1 : 1));
}

const groupsOf = (ctx: SimContext, clubId: string): AggregateGroup[] => ctx.world.fanbases[clubId]?.aggregateGroups ?? [];

function stealAmongOthers(ctx: SimContext, by: string, from: string, thief: AggregateGroup, victim: AggregateGroup): void {
  const { world, data } = ctx;
  victim.bannerHeld = false;
  changeRivalry(world, data, by, from, 'bannerStolen');
  const theft = recordTheft(world, data, {
    byClubId: by,
    byGroupId: thief.id,
    byName: thief.name,
    fromClubId: from,
    fromGroupId: victim.id,
    fromName: victim.name,
    burnedOn: null,
  });
  setFire(ctx, theft);
  tellTheft(ctx, theft, theftParams(ctx, theft));
}

export function thefts(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.banners.thefts;
  const us = world.followedClubId;
  const start = seasonStart(world, data);
  let left = cfg.maxPerSeason - allThefts(world).filter((t) => t.on >= start && t.byClubId !== us && t.fromClubId !== us).length;
  if (left <= 0) return;
  for (const { home, away } of pairsOfToday(ctx)) {
    if (left <= 0) return;
    const u = (what: string): number => lot(world.seed, world.date, lotKey('banners', what === 'chance' ? 'theft' : 'victim'), home, away, what);
    if (u('chance') >= cfg.chance[getRivalry(world, data, home, away).type]) continue;
    const from = u('side') < cfg.awayVictim ? away : home;
    const by = from === away ? home : away;
    const robbed = groupsOf(ctx, from).filter((g) => g.bannerHeld);
    const thieves = groupsOf(ctx, by);
    const victim = robbed[Math.floor(u('group') * robbed.length)];
    const thief = thieves.find((g) => g.id === world.fanbases[by]?.hegemonGroupId) ?? thieves[0];
    if (!victim || !thief) continue;
    stealAmongOthers(ctx, by, from, thief, victim);
    left--;
  }
}

export function rebirths(ctx: SimContext): void {
  const { world, data } = ctx;
  const state = world.banners;
  if (!state || state.rebirths.length === 0) return;
  const due = state.rebirths.filter((r) => r.dueOn <= world.date);
  if (due.length === 0) return;
  state.rebirths = state.rebirths.filter((r) => r.dueOn > world.date);
  const { respect } = data.balance.banners.rebirth;
  due.forEach((r, i) => {
    const fb = world.fanbases[r.clubId];
    if (!fb || !hasClub(data, r.clubId) || fb.aggregateGroups.length >= data.balance.curva.aggregate.maxGroups) return;
    const u = (what: string): number => lot(world.seed, world.date, lotKey('banners', 'born'), r.clubId, i, what);
    const born = createAggregateGroup(world, data, r.clubId, {
      name: pickName(world, data, Rng.fromSeed(Math.floor(u('name') * 0x1_0000_0000)), r.clubId),
      founded: year(world.date),
      colors: [...clubDef(data, r.clubId).colors],
      size: r.size,
      stats: { ...r.stats, respect: clamp(Math.round(respect.min + u('respect') * (respect.max - respect.min)), 0, 100) },
      ideology: { ...r.ideology },
    });
    born.ideologyPosition = r.ideologyPosition;
    if (r.honour !== undefined) inheritHonour(world, data, born, r.honour);
    updateHegemony(ctx, r.clubId);
    refreshFanbaseAggregate(world, r.clubId);
    tellBorn(ctx, r.clubId, born.name);
  });
}
