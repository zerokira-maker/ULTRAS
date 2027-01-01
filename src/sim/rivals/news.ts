/**
 * News of the relations between fanbases (sez. 14, 23): a change of type is told the day after,
 * whoever caused it (evolution.ts, a clash of ours, an event). Keys: news.rivals.<better|worse>-<to>.
 */
import { addDays, type GameDate } from '@/core/date';
import type { SimContext } from '@/core/system';
import { clubDef, hasClub } from '@/sim/football/defs';
import { pushNews } from '@/sim/media/news';
import { RIVALRY_TYPES, type Rivalry, type RivalryType } from './types';

const NEWS = ['news', 'rivals'].join('.');

/** Net change of type on a day (a stolen banner and the clash can make two steps). */
function changeOn(r: Rivalry, date: GameDate): { from: RivalryType; to: RivalryType } | null {
  let from: RivalryType | undefined;
  let to: RivalryType | undefined;
  // Newest last: stops at the first older entry.
  for (let i = r.history.length - 1; i >= 0; i--) {
    const h = r.history[i]!;
    if (h.date < date) break;
    if (h.date !== date || !h.change) continue;
    from = h.change.from;
    to ??= h.change.to;
  }
  return from && to && from !== to ? { from, to } : null;
}

export function announceChanges(ctx: SimContext): void {
  const { world, data } = ctx;
  const yesterday = addDays(world.date, -1);
  const mine = world.followedClubId;
  Object.values(world.rivalries)
    .flatMap((r) => {
      const change = changeOn(r, yesterday);
      return change && hasClub(data, r.a) && hasClub(data, r.b) ? [{ a: r.a, b: r.b, ...change }] : [];
    })
    .sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1))
    .forEach(({ a, b, from, to }) => {
      const [club, other] = b === mine ? [b, a] : [a, b];
      const direction = RIVALRY_TYPES.indexOf(to) < RIVALRY_TYPES.indexOf(from) ? 'better' : 'worse';
      pushNews(ctx, {
        key: `${NEWS}.${direction}-${to}`,
        params: { club: clubDef(data, club).name, other: clubDef(data, other).name },
        scope: 'national',
        important: club === mine,
        clubIds: [a, b],
        twins: club === mine && (from === 'twinned' || to === 'twinned'),
      });
    });
}
