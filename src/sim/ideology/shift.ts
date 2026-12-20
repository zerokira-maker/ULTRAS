/**
 * Slow change of a member's ideology (sez. 14.1): never with one click.
 * Effects accumulate `ideologyDrift`; every balance ideology.axisShiftThreshold
 * points move the axis one step (negative = towards far_left). Symmetric by design:
 * shiftIdeology(m, -x) on a mirrored member mirrors shiftIdeology(m, x).
 * Used by events (protagonist), conformity (sim/ideology/effects.ts) and splits.
 */
import type { GameData } from '@/data/loader';
import { IDEOLOGY_AXES } from '@/data/schemas/people';
import { clamp } from '@/sim/football/math';
import type { Member } from '@/sim/members/types';

export function shiftIdeology(data: GameData, m: Member, shift = 0, intensity = 0): void {
  const threshold = data.balance.ideology.axisShiftThreshold;
  m.ideology.intensity = Math.round(clamp(m.ideology.intensity + intensity, 0, 100));
  m.ideologyDrift += shift;
  let i = IDEOLOGY_AXES.indexOf(m.ideology.axis);
  while (m.ideologyDrift >= threshold && i < IDEOLOGY_AXES.length - 1) {
    m.ideologyDrift -= threshold;
    i += 1;
  }
  while (m.ideologyDrift <= -threshold && i > 0) {
    m.ideologyDrift += threshold;
    i -= 1;
  }
  // At the ends of the axis the drift cannot grow further.
  m.ideologyDrift = clamp(m.ideologyDrift, -threshold, threshold);
  // Keep the stored drift JSON-stable (no -0, 3 decimals, symmetric rounding).
  const r = (Math.sign(m.ideologyDrift) * Math.round(Math.abs(m.ideologyDrift) * 1000)) / 1000;
  m.ideologyDrift = r === 0 ? 0 : r;
  m.ideology.axis = IDEOLOGY_AXES[i] ?? m.ideology.axis;
}
