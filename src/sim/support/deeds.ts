/**
 * What the protagonist does himself during the match played live (balance powers.deeds): everybody sings,
 * and every role has its own (who films, who drums, who calms people down). It moves only the curva and the
 * group, and a little the inertia of the match (stand.ts): the dice of the match are never touched, and none is thrown. Effects x skill = 0.5 + attribute / 20:
 *   at once            barometer, energy of the curva, tension, share of the last risk of a sanction
 *   at the settlement  followers and image, morale, cash box, legal fund (counted in the panel summary)
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { DEEDS, type Deed, type DeedRule } from '@/data/schemas/powersBalance';
import { goesToday } from '@/sim/career/attendance';
import { deedsOf } from '@/sim/career/powers';
import { moveCash, moveLegalFund } from '@/sim/economy/ledger';
import type { LiveMatchState } from '@/sim/football/liveTypes';
import { clamp, round1 } from '@/sim/football/math';
import type { Group } from '@/sim/group/types';
import { growFollowers } from '@/sim/media/state';
import { getProtagonist } from '@/sim/members/people';
import { nudgeCurva } from './barometer';
import { equipmentAt } from './brought';
import { PLAYING, type PanelActionResult, type PanelEmit } from './panel';
import { plannerGroup } from './planBase';
import { judge, kindOf, remember, tell } from './stand';
import type { LivePanelSummary } from './types';

/** Is he in the stadium today: only who is there does something himself, or talks to who is in charge. */
export const atStadium = (world: World, data: GameData): boolean => goesToday(world, data);

const skillOf = (world: World, rule: DeedRule): number =>
  0.5 + getProtagonist(world).attributes[rule.attribute] / 20;

/** Why he cannot do it right now: end of the i18n key error.matchday.<...>, null when he can. */
export function deedBlock(world: World, data: GameData, s: LiveMatchState, deed: Deed): string | null {
  const p = s.panel;
  const rule = data.balance.powers.deeds[deed];
  if (!p) return 'panel.unavailable';
  if (!deedsOf(data, getProtagonist(world)).includes(deed)) return 'panel.forbidden';
  if (!atStadium(world, data)) return 'panel.absent';
  if (!PLAYING.has(s.period)) return 'panel.notPlaying';
  if ((p.cooldowns[deed] ?? 0) > s.minutesPlayed) return 'panel.cooldown';
  if (rule.perMatch !== null && (p.summary.actions[deed] ?? 0) >= rule.perMatch) return 'panel.enough';
  if (rule.needs) {
    const group = plannerGroup(world);
    if (!group || equipmentAt(world, data, group, s.matchId)[rule.needs] <= 0)
      return rule.needs === 'flag' ? 'panel.noFlags' : 'panel.noDrums';
  }
  return null;
}

export function performDeed(
  world: World,
  data: GameData,
  s: LiveMatchState,
  deed: Deed,
  emit: PanelEmit,
): PanelActionResult {
  const block = deedBlock(world, data, s, deed);
  const p = s.panel;
  if (block || !p) return { ok: false, errorKey: `error.matchday.${block}` };
  const rule = data.balance.powers.deeds[deed];
  const skill = skillOf(world, rule);
  const { stand } = data.balance.matchday.panel;
  const own = s[p.side].curva;
  const before = own.level;
  const kind = rule.delta > 0 ? kindOf(data, deed, null) : null;
  const how = kind ? judge(stand, s, p, deed, kind) : { factor: 1, reasons: [] };
  nudgeCurva(own, rule.delta * skill * how.factor, rule.energy * skill);
  if (kind) remember(stand, s, p, deed, kind);
  if (rule.tension < 0 && p.tension > 0) how.reasons.push({ key: 'calmed', good: true });
  // What only counts after the match (photos, collections) has nothing to explain here.
  if (kind || how.reasons.length > 0)
    tell(stand, data.balance.football.liveMatch.flow, s, p, { ...how, action: deed, chantId: null, outcome: 'ok', before });
  p.tension = clamp(p.tension + rule.tension * skill, 0, 100);
  const { sanctionRisks } = p.summary;
  const last = sanctionRisks.length - 1;
  if (rule.riskCut > 0 && last >= 0)
    sanctionRisks[last] = (sanctionRisks[last] ?? 0) * (1 - clamp(rule.riskCut * skill, 0, 1));
  p.cooldowns[deed] = s.minutesPlayed + rule.cooldown;
  p.summary.actions[deed] = (p.summary.actions[deed] ?? 0) + 1;
  emit({ kind: 'curvaAction', side: p.side, action: deed, chantId: null, outcome: 'ok', weight: 1 });
  return { ok: true };
}

/** After the match: what his work leaves to the group. Image and morale go with the rest of the day (matchday.ts). */
export function settleDeeds(
  world: World,
  data: GameData,
  group: Group,
  live: LivePanelSummary,
): { image: number; morale: number } {
  const out = { image: 0, morale: 0 };
  for (const deed of DEEDS) {
    const rule = data.balance.powers.deeds[deed];
    const much = (live.actions[deed] ?? 0) * skillOf(world, rule);
    if (much === 0) continue;
    out.image += rule.image * much;
    out.morale += rule.morale * much;
    if (rule.followers) growFollowers(world, data, group, rule.followers * much);
    if (rule.cash) moveCash(world, data, group, 'fundraising', round1(rule.cash * much));
    if (rule.legal) moveLegalFund(world, data, group, 'given', round1(rule.legal * much));
  }
  return out;
}
