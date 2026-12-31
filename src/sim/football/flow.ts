/**
 * Inertia of a match (sez. 16.2): `flow` from -1 (all away) to +1 (all home). What a side does pushes it its way and
 * every minute it fades; while it lasts, that side shoots and keeps the ball more. The curva can light it or break it
 * (`curvaFlow`, called by the panel), a little at a time and never beyond its own cap.
 * Absent in matches saved before it existed = level.
 */
import type { FootballBalance } from '@/data/schemas/footballBalance';
import type { NewEvent } from './liveEngine';
import type { LiveMatchState, Side } from './liveTypes';
import { clamp } from './math';

type FlowCfg = FootballBalance['liveMatch']['flow'];
export type FlowPush = keyof FlowCfg['push'];

/** The flow as `side` feels it. */
export const flowOf = (s: Pick<LiveMatchState, 'flow'>, side: Side): number => (side === 'home' ? 1 : -1) * (s.flow ?? 0);

const move = (s: LiveMatchState, side: Side, by: number): void => {
  s.flow = clamp((s.flow ?? 0) + (side === 'home' ? by : -by), -1, 1);
};

/** Something `side` did pushes the match its way. */
export const push = (cfg: FlowCfg, s: LiveMatchState, side: Side, what: FlowPush): void => move(s, side, cfg.push[what]);

/** What an action of the curva worth `points` of barometer does to the match. */
export function curvaFlow(cfg: FlowCfg, s: LiveMatchState, side: Side, points: number): 'lit' | 'broke' | null {
  const { perPoint, perAction, cap, felt } = cfg.curva;
  const before = flowOf(s, side);
  // Against them it brings the match back to level, for us it only goes up to the cap.
  const by = Math.min(perAction, points * perPoint, Math.max(0, cap - before));
  if (by <= 0) return null;
  move(s, side, by);
  // Said only when this push is felt: a real blow to their moment, or the one that lights ours.
  return before <= -felt && by >= perAction / 2 ? 'broke' : before < felt && before + by >= felt ? 'lit' : null;
}

/** End of the minute: the flow fades, and a spell of pressure starts or ends. */
export function flowMinute(cfg: FlowCfg, s: LiveMatchState, emit: (e: NewEvent) => void): void {
  s.flow = Math.round((s.flow ?? 0) * cfg.keep * 1e4) / 1e4;
  const side: Side = s.flow >= 0 ? 'home' : 'away';
  const size = Math.abs(s.flow);
  if (s.spell && (s.spell !== side || size < cfg.spellOver)) {
    emit({ kind: 'spell', side: s.spell, phase: 'end', siege: false, weight: 0 });
    delete s.spell;
  }
  if (!s.spell && size >= cfg.spellAt) {
    s.spell = side;
    const lead = side === 'home' ? s.score[0] - s.score[1] : s.score[1] - s.score[0];
    emit({ kind: 'spell', side, phase: 'start', siege: s.minute >= cfg.siegeFrom && lead <= 0, weight: 1 });
  }
}
