/**
 * Legs, substitutions and injuries of one side during a match (used by liveEngine.ts).
 *
 *   legs   100 at kick-off, minus `perMinute` each minute, more when chasing the score or a man down;
 *          every fresh footballer gives some back. What is missing costs strength.
 *   subs   from `from` on, a chance each minute that spreads the changes left over the time left. The coach
 *          reads score and clock: behind he throws on a forward, ahead late he adds a defender, otherwise he
 *          rests a tired or a booked man. `stance` keeps what he chose (+ all forward, - all behind the ball).
 *   injury the man leaves; without changes left his side stays one short.
 *
 * No RNG here: the uniforms come from the fixed draws of the minute. Every state field is optional, so that a match
 * saved before they existed goes on with nobody on the bench and full legs.
 */
import type { FootballBalance, Position } from '@/data/schemas/footballBalance';
import type { NewEvent } from './liveEngine';
import type { LiveMatchState, LiveSideState, Side, SquadEntry, SubReason } from './liveTypes';
import { clamp } from './math';

type BenchCfg = FootballBalance['liveMatch']['bench'];
type Emit = (e: NewEvent) => void;

const ELEVEN = 11;

/** Who starts on the bench: the second goalkeeper and whoever is left after ten outfield footballers. */
export function initialBench(squad: readonly Pick<SquadEntry, 'id' | 'position'>[]): string[] {
  const keeper = squad.find((f) => f.position === 'GK');
  const field = squad.filter((f) => f.position !== 'GK').slice(0, keeper ? ELEVEN - 1 : ELEVEN);
  const starts = new Set([keeper?.id, ...field.map((f) => f.id)]);
  return squad.filter((f) => !starts.has(f.id)).map((f) => f.id);
}

/** Footballers on the pitch now. */
export function active(side: LiveSideState): SquadEntry[] {
  const { sentOff, bench, off } = side;
  if (sentOff.length === 0 && !bench?.length && !off?.length) return side.squad;
  return side.squad.filter((f) => !sentOff.includes(f.id) && !bench?.includes(f.id) && !off?.includes(f.id));
}

/** Weighted pick with a given uniform in [0, 1). Null if no positive weight. */
export function pickWith<T>(items: readonly T[], weightOf: (t: T) => number, u: number): T | null {
  let total = 0;
  for (const it of items) total += Math.max(0, weightOf(it));
  if (total <= 0) return null;
  let roll = u * total;
  let last: T | null = null;
  for (const it of items) {
    const w = Math.max(0, weightOf(it));
    if (w <= 0) continue;
    last = it;
    if (roll < w) return it;
    roll -= w;
  }
  return last;
}

export const legsOf = (side: LiveSideState): number => side.legs ?? 100;
/** Men missing: sent off, or hurt with no changes left. */
export const missing = (side: LiveSideState): number => side.stats.red + (side.short ?? 0);

/** Strength points the side has lost since kick-off. */
export const tiredness = (cfg: BenchCfg, side: LiveSideState): number => (100 - legsOf(side)) * cfg.legs.strengthPerPoint;

/** One minute in the legs. `lead` = goals ahead (negative = behind). */
export function tire(cfg: BenchCfg, side: LiveSideState, lead: number): void {
  const l = cfg.legs;
  const load = 1 + (lead < 0 ? l.chasing : 0) + missing(side) * l.shortHanded;
  side.legs = clamp(legsOf(side) - l.perMinute * load, 0, 100);
}

/** Goal rate factors [own, against] of the coach's stance. */
export const stanceFactors = (cfg: BenchCfg, side: LiveSideState): [number, number] => {
  const v = side.stance ?? 0;
  return [1 + cfg.subs.stanceOwn * v, 1 + cfg.subs.stanceAgainst * v];
};

/** Takes `out` off and brings on somebody for `role`: a named footballer of the bench, or one of the others. */
function change(cfg: BenchCfg, s: LiveMatchState, which: Side, out: SquadEntry | null, role: Position, why: SubReason, emit: Emit): void {
  const side = s[which];
  const on = side.squad.find((f) => f.position === role && side.bench?.includes(f.id)) ?? null;
  if (on) side.bench = (side.bench ?? []).filter((id) => id !== on.id);
  if (out && why !== 'injury') side.off = [...(side.off ?? []), out.id];
  side.subs = (side.subs ?? 0) + 1;
  side.legs = clamp(legsOf(side) + cfg.legs.relief, 0, 100);
  const step = why === 'attack' ? 1 : why === 'cover' ? -1 : 0;
  if (step !== 0) side.stance = clamp((side.stance ?? 0) + step, -cfg.subs.stanceMax, cfg.subs.stanceMax);
  emit({ kind: 'sub', side: which, footballerId: out?.id ?? null, inId: on?.id ?? null, role, why, weight: 1 });
}

/** The coach's minute. `u` decides whether, `uWho` who comes off. `end` = last regular minute of the match so far. */
export function coachMinute(cfg: BenchCfg, s: LiveMatchState, which: Side, end: number, u: number, uWho: number, emit: Emit): void {
  const c = cfg.subs;
  const side = s[which];
  const lead = which === 'home' ? s.score[0] - s.score[1] : s.score[1] - s.score[0];
  // The score has turned: what he had chosen for the old one no longer holds.
  if ((side.stance ?? 0) * lead > 0) side.stance = 0;
  const left = c.max - (side.subs ?? 0);
  if (s.minute < c.from || left <= 0) return;
  const time = Math.max(c.minTime, end - s.minute);
  if (u >= Math.min(c.maxChance, (left / time) * c.pace * (lead < 0 ? c.hurry : 1))) return;
  const why: SubReason = lead < 0 && s.minute >= c.attackFrom ? 'attack' : lead > 0 && s.minute >= c.coverFrom ? 'cover' : 'fresh';
  const weights = c.out[why];
  const booked = (f: SquadEntry): boolean => side.booked.includes(f.id);
  const out = pickWith(active(side), (f) => (weights[f.position] ?? 0) * (booked(f) ? c.bookedFactor : 1), uWho);
  if (!out) return;
  const role: Position = why === 'attack' ? 'FW' : why === 'cover' ? 'DF' : out.position;
  change(cfg, s, which, out, role, why === 'fresh' && booked(out) ? 'booked' : why, emit);
}

/** Somebody may get hurt: `u` whether and which side, `uWho` who. */
export function injuryMinute(cfg: BenchCfg, s: LiveMatchState, u: number, uWho: number, emit: Emit): void {
  const chance = cfg.injuriesPerMatch / 90;
  if (u >= chance) return;
  const which: Side = u < chance / 2 ? 'home' : 'away';
  const side = s[which];
  const hurt = pickWith(active(side), (f) => (f.position === 'GK' ? cfg.keeperInjury : 1), uWho);
  if (!hurt) return;
  const stays = (side.subs ?? 0) >= cfg.subs.max;
  side.off = [...(side.off ?? []), hurt.id];
  if (stays) side.short = (side.short ?? 0) + 1;
  emit({ kind: 'injury', side: which, footballerId: hurt.id, short: stays, weight: 2 });
  if (!stays) change(cfg, s, which, hurt, hurt.position, 'injury', emit);
}
