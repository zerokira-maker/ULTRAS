/** Pure UI logic of «Imprese». */
import { diffDays } from '@/core/date';
import type { VentureBrief, ActiveVentureView, FinaleMoveView, VentureMoveView, VentureRecordView } from '@/sim/ventures/views';
import type { IconName } from '../../art/icons';
import type { FinaleAim, VentureMode } from '@/data/schemas/ventures';

export const MODE_ICON: Record<VentureMode, IconName> = { calm: 'handshake', hard: 'megaphone', offer: 'coins', stealth: 'key' };
export const AIM_ICON: Record<FinaleAim, IconName> = { push: 'route', shield: 'shield', time: 'clock' };

/** What is being looked at on the map. */
export interface Target {
  kind: 'place' | 'person';
  id: string;
}

/** The one chosen, while it is there; else the first place with something to do. */
export function targetOf(v: Pick<ActiveVentureView, 'places' | 'people'>, chosen: Target | null): Target | null {
  const list = chosen?.kind === 'person' ? v.people : v.places;
  if (chosen && list.some((x) => x.id === chosen.id)) return chosen;
  const place = v.places.find((p) => p.open > 0) ?? v.places[0];
  return place ? { kind: 'place', id: place.id } : null;
}

const openFirst = <T extends { blocked: unknown }>(list: readonly T[]): T[] => [...list.filter((m) => !m.blocked), ...list.filter((m) => m.blocked)];

/** Moves of a place (with its people) or of a person, those he can make first. */
export const movesAt = (moves: readonly VentureMoveView[], at: Target): VentureMoveView[] =>
  openFirst(moves.filter((m) => (at.kind === 'place' ? m.place : m.person) === at.id));

/** Those he can play, then those out of reach now, then those without their cards. */
export function finaleOrder(moves: readonly FinaleMoveView[]): FinaleMoveView[] {
  const bare = (m: FinaleMoveView) => m.needs.some((n) => !n.held);
  return [...openFirst(moves.filter((m) => !bare(m))), ...moves.filter(bare)];
}

/** ventureUi.alarm.<word> */
export function alarmWord(alarm: number): 'calm' | 'stirred' | 'wary' | 'ready' {
  if (alarm < 15) return 'calm';
  if (alarm < 40) return 'stirred';
  return alarm < 70 ? 'wary' : 'ready';
}

/** Share of `total` in percent, for a bar. */
export const percent = (value: number, total: number): number => (total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0);

/** The end of a story stands out for a week. */
const FRESH_DAYS = 7;
export const freshEnd = (done: readonly VentureRecordView[], today: string): VentureRecordView | null => {
  const last = done[0];
  return last?.text && diffDays(last.on, today) <= FRESH_DAYS ? last : null;
};

/** The sacrifice and the finale come before another day goes by. */
export const finaleWaits = (brief: Pick<VentureBrief, 'stage'> | null | undefined): boolean => brief?.stage === 'sacrifice' || brief?.stage === 'finale';
