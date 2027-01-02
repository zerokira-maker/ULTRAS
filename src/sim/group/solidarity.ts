/**
 * A group that helps people outside the curva (M11): a town after a flood, a family, a hospital, its own neighbourhood.
 * The only writer of Group.solidarity. Rules and numbers: src/data/schemas/solidarityBalance.ts. Every chance is a lot; the
 * engine RNG only picks the wording of a news item.
 *
 *   solidarityOpen(world, data, group)      there is room for an occasion today (condition solidarity)
 *   solidarityDone(world, group, filter)    something was done in the last N days (condition solidarityDone)
 *   helpOut(ctx, group, deed)               done: the money, and what comes of it. Uses the occasion
 *   letItPass(ctx, group)                   they said no: uses the occasion, nothing else
 *   solidarityMonth(ctx)                    month end: the groups of our curva led by an NPC, ours included
 *
 * The events tell what follows from their own choices; what an NPC leader does is in the local news.
 */
import { diffDays, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { SOLIDARITY_KINDS, SOLIDARITY_MEANS, type SolidarityKind, type SolidarityMeans } from '@/data/schemas/solidarityBalance';
import { shiftMorale } from '@/sim/club/stats';
import { moveCash } from '@/sim/economy/ledger';
import { cashOverRent } from '@/sim/economy/spending';
import { lot } from '@/sim/football/math';
import { pushNews } from '@/sim/media/news';
import { nudge } from '@/sim/media/state';
import { addClubRelation } from '@/sim/support/planBase';
import { changeHonour } from './honour';
import { activeGroups, groupLeaderId, protagonistGroupId, protagonistLeads } from './queries';
import type { Group } from './types';

export interface SolidarityDeed {
  kind: SolidarityKind;
  means: SolidarityMeans;
  date: GameDate;
  /** Done to be seen. */
  show: boolean;
}

/** Group.solidarity. Absent: never an occasion. */
export interface SolidarityState {
  /** Season of `used`: the occasions it has had, those it let pass included. */
  season: number;
  used: number;
  /** Day of the last occasion. */
  lastOn: GameDate;
  /** Newest last, at most balance solidarity.remember. */
  deeds: SolidarityDeed[];
}

/* ---------------------------------------------------------------- reads */

const usedNow = (world: World, group: Group): number => (group.solidarity?.season === world.season ? group.solidarity.used : 0);

/** Occasions of a season: one or two. */
export const occasionsOf = (world: World, data: GameData, group: Group): number =>
  lot(world.seed, world.season, lotKey('solidarity', 'count'), group.id) < data.balance.solidarity.twice ? 2 : 1;

/** The protagonist has one on the table already: it is the occasion. */
const onTheTable = (world: World, data: GameData): boolean =>
  world.events.pending.some(({ eventId }) =>
    data.events.find((e) => e.id === eventId)?.conditions.some((c) => c.type === 'solidarity'),
  );

export function solidarityOpen(world: World, data: GameData, group: Group): boolean {
  const { lastOn } = group.solidarity ?? {};
  return (
    usedNow(world, group) < occasionsOf(world, data, group) &&
    (lastOn === undefined || diffDays(lastOn, world.date) >= data.balance.solidarity.gapDays) &&
    !(protagonistGroupId(world) === group.id && onTheTable(world, data))
  );
}

export interface DoneFilter {
  kinds?: readonly SolidarityKind[] | undefined;
  withinDays: number;
  show?: boolean | undefined;
}

export const solidarityDone = (world: World, group: Group, { kinds, withinDays, show }: DoneFilter): boolean =>
  (group.solidarity?.deeds ?? []).some(
    (d) => diffDays(d.date, world.date) <= withinDays && (!kinds || kinds.includes(d.kind)) && (show === undefined || d.show === show),
  );

/* ---------------------------------------------------------------- deeds */

/** The state after one more occasion, used today. */
function useOccasion(world: World, group: Group): SolidarityState {
  const used = usedNow(world, group) + 1;
  const { deeds = [] } = group.solidarity ?? {};
  return (group.solidarity = { season: world.season, used, lastOn: world.date, deeds });
}

export function letItPass({ world }: SimContext, group: Group): void {
  useOccasion(world, group);
}

export interface Help {
  kind: SolidarityKind;
  means: SolidarityMeans;
  /** Euro of the cash box: what there is, never below zero. */
  amount?: number | undefined;
  show?: boolean | undefined;
  /** How much of it there was: 1 = as it should be. */
  scale?: number | undefined;
}

export function helpOut(ctx: SimContext, group: Group, { kind, means, amount = 0, show = false, scale = 1 }: Help): void {
  const { world, data } = ctx;
  const cfg = data.balance.solidarity;
  const paid = amount > 0 ? -moveCash(world, data, group, 'solidarity', -amount) / amount : 1;
  const state = useOccasion(world, group);
  const before = state.deeds.filter((d) => diffDays(d.date, world.date) <= cfg.returns.days).length;
  const fresh = cfg.returns.factor ** before;
  const worth = fresh * scale * Math.max(cfg.least, paid);
  const gain = cfg.means[means];
  nudge(group, { publicImage: gain.image * worth * (show ? cfg.show.image : 1) });
  shiftMorale(world, group, gain.morale * worth * (show ? cfg.show.morale : 1));
  addClubRelation(world, group.id, gain.club * worth);
  if (!show && fresh >= cfg.returns.honourFrom) changeHonour(world, data, group, 'solidarity', { scale: worth });
  state.deeds.push({ kind, means, date: world.date, show });
  if (state.deeds.length > cfg.remember) state.deeds.splice(0, state.deeds.length - cfg.remember);
}

/* ------------------------------------------------------------ the month */

export function solidarityMonth(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.solidarity.npc;
  for (const group of activeGroups(world)) {
    if (group.clubId !== world.followedClubId || protagonistLeads(world, data, group.id)) continue;
    const leader = world.members[groupLeaderId(group) ?? ''];
    if (!leader || usedNow(world, group) > 0 || !solidarityOpen(world, data, group)) continue;
    const draw = (key: 'npc' | 'npcKind' | 'npcMeans' | 'npcShow'): number => lot(world.seed, world.date, lotKey('solidarity', key), group.id);
    if (draw('npc') >= cfg.base + (cfg.care * (leader.attributes.sociability - 10)) / 10) continue;
    const pick = <T>(list: readonly T[], u: number): T => list[Math.floor(u * list.length)]!;
    const rich = cashOverRent(data, group) >= cfg.cost * cfg.cashTimes;
    const means = rich ? pick(SOLIDARITY_MEANS, draw('npcMeans')) : 'volunteers';
    const kind = pick(SOLIDARITY_KINDS, draw('npcKind'));
    const show = draw('npcShow') < cfg.show;
    helpOut(ctx, group, { kind, means, amount: means === 'volunteers' ? 0 : cfg.cost, show, scale: cfg.scale });
    pushNews(ctx, { key: `news.solidarity.${show ? 'shown' : kind}`, params: { group: group.name }, scope: 'local' });
  }
}
