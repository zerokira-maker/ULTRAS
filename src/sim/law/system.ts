/**
 * Law system (sez. 19). Order: ... trips -> clashes -> LAW -> economy -> career -> events.
 *   init         bus: police in a fight of our group raises suspicion; from a DASPO on the group answers for who has it
 *   onDayStart   DASPO past their end are lifted (before career reads attendance); trials (verdict.ts),
 *                lawyers hired by an NPC, security of the group (security.ts).
 *   onDayEnd     the banner for the banned members, at the home match it was waiting for (bannedMoves.ts)
 *   onWeekEnd    heat decay; questura convocation of the protagonist (heat >= threshold);
 *                searches of the stored material of the followed curva's groups, at the protagonist's
 *                home; what the informer told, check started by an NPC.
 *   onMonthEnd   questore severity drift; what the leaders do for their banned members, and those left alone; suspicion
 *                fades, somebody may start talking.
 * Routine draws are pure lots keyed by (seed, date, ...): they never consume the main
 * RNG stream, so adding/removing law checks does not reshuffle the rest of the game.
 * Flags for events: law.convoked (set on a convocation, cleared next week).
 * Text keys (content agent): inbox.law.convocation.{title|body}.
 */
import { diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { lotKey } from '@/core/lots';
import { clamp, lot } from '@/sim/football/math';
import { activeGroups } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import type { SimSystem } from '@/core/system';
import { decayHeat, driftQuestore, severityFactor } from './heat';
import { lotRoller, ramp } from './chance';
import { bannedMonth, noteBan, showBanners } from './bannedMoves';
import { npcCheck } from './check';
import { knockAtHome, weeklyHomeSearch } from './homeSearch';
import { informerMonth, informerWeek, leakFactor, leakOf, noteLeak } from './informer';
import { expireDaspos } from './justice';
import { npcLawyers } from './lawyers';
import { searchStorage } from './search';
import { settleSecurity } from './security';
import { settleTrials } from './verdict';
import { materialKeeper } from './who';

const NS = ['inbox', 'law'].join('.');

function weeklyConvocation(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.law;
  delete world.flags['law.convoked'];
  const p = getProtagonist(world);
  const last = world.law.lastConvocation;
  if (last && diffDays(last, world.date) < cfg.convocation.minDaysBetween) return;
  const chance = ramp(p.status.heat, cfg.thresholds.convocation, cfg.convocation.weeklyChance) * severityFactor(world, data, world.groups[p.groupId ?? '']);
  if (lot(world.seed, world.date, lotKey('law', 'convocation')) >= clamp(chance, 0, 1)) return;
  world.law.lastConvocation = world.date;
  world.flags['law.convoked'] = 1;
  pushMessage(ctx, { kind: 'info', titleKey: `${NS}.convocation.title`, bodyKey: `${NS}.convocation.body`, params: {}, important: true });
}

function weeklySearches(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.law;
  for (const g of activeGroups(world)) {
    if (g.clubId !== world.followedClubId || !g.inventory.some((i) => i.illegal)) continue;
    const last = world.law.lastSearch[g.id];
    if (last && diffDays(last, world.date) < cfg.search.minDaysBetween) continue;
    const informed = leakFactor(data.balance.justice.informer.searchFactor, leakOf(world, g));
    const chance =
      ramp(g.stats.heat, cfg.thresholds.search, cfg.search.weeklyChance) * severityFactor(world, data, g) * informed;
    if (lot(world.seed, world.date, lotKey('law', 'search'), g.id) >= clamp(chance, 0, 1)) continue;
    const storage = g.hq && lot(world.seed, world.date, lotKey('law', 'searchPlace'), g.id) < cfg.search.hqShare ? 'hq' : 'home';
    if (storage === 'home' && materialKeeper(g) === world.protagonistId) {
      world.law.lastSearch[g.id] = world.date;
      knockAtHome(ctx);
      continue;
    }
    searchStorage(ctx, g, storage, lotRoller(ctx, `${lotKey('law', 'searchRoller')}${g.id}`));
  }
}

export const lawSystem: SimSystem = {
  id: 'law',
  init(ctx) {
    const { world } = ctx;
    ctx.bus.on('clash:resolved', ({ clashId, resolution }) => {
      const record = resolution === 'police' ? world.clashes.history.find((c) => c.id === clashId) : undefined;
      const group = world.groups[record?.context.groupId ?? ''];
      if (group) noteLeak(ctx, group, 'byPolice');
    });
    ctx.bus.on('law:daspo', ({ memberId }) => noteBan(ctx, memberId));
  },
  onDayStart(ctx) {
    expireDaspos(ctx);
    settleTrials(ctx);
    npcLawyers(ctx);
    settleSecurity(ctx);
  },
  onDayEnd(ctx) {
    showBanners(ctx);
  },
  onWeekEnd(ctx) {
    decayHeat(ctx.world, ctx.data);
    weeklyConvocation(ctx);
    weeklySearches(ctx);
    weeklyHomeSearch(ctx);
    informerWeek(ctx);
    npcCheck(ctx);
  },
  onMonthEnd(ctx) {
    driftQuestore(ctx.world, ctx.data);
    bannedMonth(ctx);
    informerMonth(ctx);
  },
};
