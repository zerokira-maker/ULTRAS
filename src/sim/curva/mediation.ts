/** Mediation between two groups of the curva: the spokesperson and the capo ultras (sez. 9, 13). */
import { addDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { lot } from '@/sim/football/math';
import { groupLeaderId } from '@/sim/group/queries';
import { changeRelation, getRelation, pairKey } from '@/sim/members/relations';
import { curvaVoice, diplomacySkill, ownGroup, type CurvaError } from './common';
import { tell } from './news';
import { followedGroups } from './queries';
import { changeCurvaRelation, changeLasting, getCurvaRelation } from './relations';
import { curvaState, tellStory } from './state';

export function mediationBlock(world: World, a: string, b: string): CurvaError | null {
  if (!ownGroup(world)) return 'notMember';
  const voice = curvaVoice(world);
  if (voice !== 'capo' && voice !== 'spokesperson') return 'role';
  const ids = followedGroups(world).map((g) => g.id);
  const rel = getCurvaRelation(world, world.followedClubId, a, b);
  if (!rel || !ids.includes(a) || !ids.includes(b)) return 'unknownPair';
  if (rel.type !== 'tension' && rel.type !== 'conflict') return 'notTense';
  const state = world.curva;
  if (state?.nextMediationOn && world.date < state.nextMediationOn) return 'mediationPause';
  if (world.date < (state?.restUntil[pairKey(a, b)] ?? '')) return 'mediationRest';
  return null;
}

/** Leaders of the two groups, the mediator himself left out. */
const leadersOf = (world: World, a: string, b: string): string[] =>
  [a, b].flatMap((id) => {
    const leader = world.groups[id] ? groupLeaderId(world.groups[id]) : null;
    return leader && leader !== world.protagonistId ? [leader] : [];
  });

export function mediationOdds(world: World, data: GameData, a: string, b: string): number {
  const cfg = data.balance.curva.mediation;
  const me = world.protagonistId;
  const leaders = leadersOf(world, a, b);
  const personal = leaders.reduce((sum, id) => sum + getRelation(world, me, id), 0) / Math.max(1, leaders.length);
  const grudge = getCurvaRelation(world, world.followedClubId, a, b)?.grudge ?? 0;
  const s =
    cfg.base +
    cfg.skill * diplomacySkill(world, me) +
    (cfg.personal * personal) / 100 +
    (curvaVoice(world) === 'capo' ? cfg.capo : 0) -
    (cfg.grudge * grudge) / 100;
  return 1 / (1 + Math.exp(-cfg.slope * s));
}

/** Checked by the caller: mediationBlock(). */
export function mediate(ctx: SimContext, a: string, b: string): void {
  const { world, data } = ctx;
  const cfg = data.balance.curva.mediation;
  const state = curvaState(world);
  const pair = pairKey(a, b);
  const success = lot(world.seed, world.date, lotKey('curva', 'mediation'), pair) < mediationOdds(world, data, a, b);
  for (const [key, until] of Object.entries(state.restUntil)) if (until <= world.date) delete state.restUntil[key];
  state.restUntil[pair] = addDays(world.date, cfg.restDays);
  state.nextMediationOn = addDays(world.date, cfg.pauseDays);
  if (success) changeLasting(world, data, a, b, cfg.success);
  else for (const id of leadersOf(world, a, b)) changeRelation(world, world.protagonistId, id, cfg.failure.personal);
  changeCurvaRelation(world, data, world.followedClubId, a, b, success ? cfg.success.value : cfg.failure.value);
  const params = { group: world.groups[a]?.name ?? '', other: world.groups[b]?.name ?? '' };
  tellStory(world, data, { kind: success ? 'mediated' : 'mediationFailed', ...params });
  tell(ctx, `mediation.${success ? 'yes' : 'no'}`, params, { important: true });
}
