/**
 * Which other fanbases come to help in a clash (sez. 14, 18.2). Twinned fanbases come
 * unless they are friends of the opponent; friendly ones only against an enemy of their
 * own. They must be near enough (farther if the opponent is their enemy) and bring
 * numbers comparable to ours. Pure: lot() draws, no RNG.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { lotKey } from '@/core/lots';
import { clubDistanceKm } from '@/sim/career/attendance';
import { lot } from '@/sim/football/math';
import { getRivalry } from '@/sim/rivals/relations';
import type { ClashAlly, ClashContext } from './types';

export function alliesFor(
  world: World,
  data: GameData,
  context: Pick<ClashContext, 'place' | 'ground' | 'opponentClubId' | 'ownNumbers'>,
): ClashAlly[] {
  const rules = data.balance.clashes.choices.allies;
  const us = world.followedClubId;
  const them = context.opponentClubId;
  // Where it happens: our city at home, otherwise theirs.
  const city = context.ground === 'home' ? us : them;

  const coming: { clubId: string; twinned: boolean; km: number }[] = [];
  for (const clubId of Object.keys(world.clubs)) {
    if (clubId === us || clubId === them) continue;
    const toUs = getRivalry(world, data, us, clubId).type;
    if (toUs !== 'twinned' && toUs !== 'friendly') continue;
    const toThem = getRivalry(world, data, clubId, them).type;
    const enemy = toThem === 'rival' || toThem === 'hatred';
    if (toUs === 'friendly' && !enemy) continue;
    if (toUs === 'twinned' && (toThem === 'twinned' || toThem === 'friendly')) continue;
    const km = clubDistanceKm(data, clubId, city);
    if (km > (enemy ? rules.enemyKm : rules.maxKm)) continue;
    coming.push({ clubId, twinned: toUs === 'twinned', km });
  }
  // Twinned first, then the nearest: they fill the places up to the cap.
  coming.sort((a, b) => Number(b.twinned) - Number(a.twinned) || a.km - b.km || (a.clubId < b.clubId ? -1 : 1));

  const salt = lotKey('clashes', 'allies');
  let room = Math.round(context.ownNumbers * rules.share.max);
  const out: ClashAlly[] = [];
  for (const c of coming) {
    const u = lot(world.seed, world.date, salt, c.clubId, context.place);
    const wanted = Math.round(context.ownNumbers * (rules.share.min + (rules.share.max - rules.share.min) * u));
    const fanbase = world.fanbases[c.clubId]?.aggregate.numbers ?? 0;
    const numbers = Math.min(room, wanted, Math.round(fanbase * data.balance.rivals.reinforcementShare));
    if (numbers <= 0) continue;
    out.push({ clubId: c.clubId, numbers });
    room -= numbers;
  }
  return out;
}
