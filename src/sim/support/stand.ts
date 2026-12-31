/**
 * How the stand takes what it is asked to do (sez. 16.2; numbers in balance matchday.panel.stand). The barometer
 * points of an action are multiplied by
 *   again     the same chant (or the same gesture) done a few minutes ago; it wears off with the minutes
 *   moment    what just happened on the pitch: what fits a goal conceded does not fit a quiet spell
 *   together  voices, rhythm and colours within a few minutes of each other
 *   breath    energy left: a tired curva gives less, one that kept its breath gives more in the final minutes
 *   heat      tension: a little lights the curva, too much takes its mind off the match
 *   pace      push now, or save the breath (chosen by who leads the chants)
 * No dice. What has been judged is kept in PanelState.last, so that the panel can say why AFTER it is done.
 * Every field is optional in the saved match: absent = nothing done yet, normal pace.
 */
import type { MatchdayBalance, StandKind, StandMoment } from '@/data/schemas/matchdayBalance';
import type { Deed } from '@/data/schemas/powersBalance';
import type { FootballBalance } from '@/data/schemas/footballBalance';
import { curvaFlow, flowOf } from '@/sim/football/flow';
import type { LiveMatchState } from '@/sim/football/liveTypes';
import { clamp, round1 } from '@/sim/football/math';
import { chantDef } from './chants';
import type { GameData } from '@/data/loader';
import type { PanelAction, PanelState, StandReason, StandResult } from './types';

type StandCfg = MatchdayBalance['panel']['stand'];
type Part = 'voice' | 'rhythm' | 'colour';

const PART: Partial<Record<StandKind, Part>> = {
  support: 'voice', against: 'voice', historic: 'voice', memory: 'voice', protest: 'voice', answer: 'voice',
  drum: 'rhythm', clap: 'rhythm',
  flags: 'colour', choreography: 'colour', pyro: 'colour',
};
const DEED_KIND: Partial<Record<Deed, StandKind>> = { sing: 'support', lead: 'support', wave: 'flags', hold: 'flags', drum: 'drum' };

/** What kind of thing it is for the stand; null when it is not something the curva does together. */
export function kindOf(data: GameData, action: PanelAction | Deed, chantId: string | null): StandKind | null {
  if (action === 'chant') return (chantId ? chantDef(data, chantId)?.type : undefined) ?? 'support';
  if (action === 'silence' || action === 'protest') return null;
  return DEED_KIND[action as Deed] ?? (action in PART || action === 'banner' ? (action as StandKind) : null);
}

/** What is happening on the pitch, as the stand feels it. */
export function momentOf(cfg: StandCfg, s: LiveMatchState, p: PanelState): StandMoment {
  const m = cfg.moment;
  if (p.goal && s.minutesPlayed - p.goal.at <= m.goalMinutes) return p.goal.own ? 'scored' : 'conceded';
  if (s.minute >= m.finaleFrom && Math.abs(s.score[0] - s.score[1]) <= 1) return 'finale';
  const flow = flowOf(s, p.side);
  return flow <= -m.flow ? 'under' : flow >= m.flow ? 'pushing' : 'calm';
}

export type TensionLevel = 'calm' | 'warm' | 'hot';
export const tensionLevel = (cfg: StandCfg, tension: number): TensionLevel =>
  tension >= cfg.heat.hot ? 'hot' : tension >= cfg.heat.warm ? 'warm' : 'calm';
export type BreathLevel = 'fresh' | 'tired' | 'spent';
export const breathLevel = (cfg: StandCfg, energy: number): BreathLevel =>
  energy < cfg.breath.spent ? 'spent' : energy < cfg.breath.tired ? 'tired' : 'fresh';

/** Real cost of an order at the pace that was chosen. */
export const paceCost = (cfg: StandCfg, p: PanelState, energy: number): number =>
  energy > 0 && p.pace ? round1(energy * cfg.pace[p.pace].cost) : energy;

/** Factor on the points, with the reasons that moved it, strongest first. */
export function judge(
  cfg: StandCfg,
  s: LiveMatchState,
  p: PanelState,
  what: string,
  kind: StandKind,
): { factor: number; reasons: StandReason[] } {
  const found: { key: StandReason['key']; by: number }[] = [];
  const now = s.minutesPlayed;
  const done = p.done ?? [];

  const again = kind === 'answer' ? null : PART[kind] === 'voice' ? cfg.again.chant : cfg.again.other;
  if (again) {
    let worn = 0;
    for (const d of done) if (d.what === what && now - d.at < again.minutes) worn += again.loss * (1 - (now - d.at) / again.minutes);
    if (worn > 0) found.push({ key: 'again', by: Math.max(cfg.again.min, 1 - worn) });
  }
  const moment = momentOf(cfg, s, p);
  found.push({ key: moment, by: cfg.moment.fits[moment][kind] ?? 1 });

  const mine = PART[kind];
  if (mine) {
    const others = new Set<Part>();
    for (const d of done) {
      const part = PART[d.kind];
      if (part && part !== mine && now - d.at <= cfg.together.minutes) others.add(part);
    }
    if (others.size > 0) found.push({ key: others.size > 1 ? 'allTogether' : 'together', by: 1 + cfg.together.perPart * others.size });
  }
  const energy = s[p.side].curva.energy;
  const breath = breathLevel(cfg, energy);
  if (breath !== 'fresh') found.push({ key: breath, by: cfg.breath[breath === 'spent' ? 'spentFactor' : 'tiredFactor'] });
  else if (s.minute >= cfg.moment.finaleFrom) found.push({ key: 'kept', by: cfg.breath.keptFactor });
  const heat = tensionLevel(cfg, p.tension);
  if (heat !== 'calm') found.push({ key: heat, by: cfg.heat[heat === 'hot' ? 'hotFactor' : 'warmFactor'] });
  if (p.pace) found.push({ key: p.pace, by: cfg.pace[p.pace].gain });

  const factor = clamp(found.reduce((f, r) => f * r.by, 1), cfg.min, cfg.max);
  const reasons = found
    .filter((r) => Math.abs(r.by - 1) >= cfg.worthSaying)
    .sort((a, b) => Math.abs(Math.log(b.by)) - Math.abs(Math.log(a.by)))
    .map((r) => ({ key: r.key, good: r.by > 1 }));
  return { factor, reasons };
}

/** Remembers what was done, for the next judgements. */
export function remember(cfg: StandCfg, s: LiveMatchState, p: PanelState, what: string, kind: StandKind): void {
  const keep = Math.max(cfg.again.chant.minutes, cfg.again.other.minutes, cfg.together.minutes);
  p.done = [...(p.done ?? []).filter((d) => s.minutesPlayed - d.at <= keep), { what, kind, at: s.minutesPlayed }];
}

/** The team feels what the barometer really gained; the panel gets the reasons. */
export function tell(
  cfg: StandCfg,
  flow: FootballBalance['liveMatch']['flow'],
  s: LiveMatchState,
  p: PanelState,
  r: Pick<StandResult, 'action' | 'chantId' | 'outcome'> & { factor: number; reasons: StandReason[]; before: number },
): void {
  const { factor, before, reasons, ...rest } = r;
  const gained = round1(s[p.side].curva.level - before);
  p.last = {
    ...rest,
    minute: s.minute,
    gained,
    verdict: r.outcome !== 'ok' || factor <= cfg.poor ? 'poor' : factor >= cfg.good ? 'good' : 'fair',
    reasons: reasons.slice(0, cfg.reasons),
    team: gained > 0 ? curvaFlow(flow, s, p.side, gained) : null,
  };
}

/** One minute: who scored last, and what the chosen pace costs or gives back. */
export function standMinute(cfg: StandCfg, s: LiveMatchState, p: PanelState): void {
  const seen = p.seen ?? s.score;
  const own = p.side === 'home' ? 0 : 1;
  const [a, b] = [s.score[own] - seen[own], s.score[1 - own]! - seen[1 - own]!];
  if (a > 0 || b > 0) p.goal = { own: a > 0, at: s.minutesPlayed };
  p.seen = [s.score[0], s.score[1]];
  if (!p.pace) return;
  const { energy, level } = cfg.pace[p.pace];
  const c = s[p.side].curva;
  // Nobody pushes without breath: it goes back to normal by itself.
  if (p.pace === 'push' && c.energy <= cfg.pace.pushDownTo) {
    delete p.pace;
    return;
  }
  c.energy = clamp(c.energy + energy, 0, 100);
  c.level = round1(clamp(c.level + level, 0, 100));
}
