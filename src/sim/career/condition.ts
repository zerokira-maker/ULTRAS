/**
 * Physical condition of the protagonist (0-100, sez. 9.3 "condizione fisica").
 *   - it comes back by itself, a little a day (sim/career/system.ts), not during an injury;
 *   - an injury takes balance career.injuryCondition: perDay for every day out, at least min;
 *   - how it happened stays with it (status.injuryCause): inbox message, profile, missed match;
 *   - in a clash every point missing adds clashes.riskPerMissingCondition to his own risks
 *     (hurt, stopped, arrested). His only: the result of the fight and the other members do not change.
 */
import { addDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubDef } from '@/sim/football/defs';
import { getProtagonist, isInjured } from '@/sim/members/people';
import type { InjuryCause, Member } from '@/sim/members/types';

/** Key of profile.injuryCause.* when nothing says how it happened. */
export const UNKNOWN_CAUSE = 'unknown';

/** Params of profile.injuryCause.clash. */
export const clashCauseParams = (data: GameData, context: { opponentClubId: string; place: string }): TextParams => ({
  opponent: clubDef(data, context.opponentClubId).name,
  place: `$t(clash.place.${context.place})`,
});

/** The injury he has now. `on` is null when nobody wrote down how it happened. */
export interface InjuryView {
  on: string | null;
  until: string;
  /** Text: profile.injuryCause.<key>. */
  key: string;
  params: TextParams;
}

export function currentInjury(world: World, data: GameData): InjuryView | null {
  const p = getProtagonist(world);
  const until = p.status.injuryUntil;
  if (until === null || !isInjured(p, world.date)) return null;
  const cause = p.status.injuryCause;
  if (cause) return { on: cause.on, until, key: cause.key, params: cause.params ?? {} };
  // Saves from before the cause was kept: the clash that did it may still be in the records.
  const clash = world.clashes.history.findLast((r) => r.protagonist?.injuredUntil === until);
  if (clash) return { on: clash.date, until, key: 'clash', params: clashCauseParams(data, clash.context) };
  return { on: null, until, key: UNKNOWN_CAUSE, params: {} };
}

/** Tells him he is out, how it happened and until when. Its own id: those of the engine do not move. */
export function tellInjury(ctx: SimContext, cause: Omit<InjuryCause, 'on'>): void {
  const { world } = ctx;
  const base = `injury-${world.date}`;
  const same = world.inbox.filter((m) => m.id.startsWith(base)).length;
  pushMessage(ctx, {
    id: same > 0 ? `${base}-${same + 1}` : base,
    kind: 'info',
    titleKey: 'inbox.career.injury.title',
    bodyKey: 'inbox.career.injury.body',
    params: { ...cause.params, cause: cause.key, until: getProtagonist(world).status.injuryUntil ?? world.date },
    important: true,
  });
}

/**
 * Puts him out for `days` and takes the condition it costs. A longer injury is never shortened,
 * and keeps its cause. The caller tells him (tellInjury).
 */
export function injureProtagonist(world: World, data: GameData, days: number, cause: Omit<InjuryCause, 'on'>): void {
  const { status } = getProtagonist(world);
  const { perDay, min } = data.balance.career.injuryCondition;
  const until = addDays(world.date, days);
  if (status.injuryUntil === null || status.injuryUntil < until) {
    status.injuryUntil = until;
    status.injuryCause = { on: world.date, ...cause };
  }
  status.condition = Math.max(0, status.condition - Math.max(min, days * perDay));
}

/** Multiplier of his own risks in a clash: 1 when he is fit. */
export function clashRiskFactor(data: GameData, m: Pick<Member, 'status'>): number {
  return 1 + (100 - m.status.condition) * data.balance.clashes.riskPerMissingCondition;
}
