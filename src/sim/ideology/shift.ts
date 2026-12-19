/**
 * Slow change of the protagonist's ideology (sez. 14.1): never with one click.
 * Effects accumulate `ideologyDrift`; every balance ideology.axisShiftThreshold
 * points move the axis one step (negative = towards far_left). Symmetric by design.
 * M3: group ideology, member distance effects.
 */
import type { GameData } from '@/data/loader';
import { IDEOLOGY_AXES } from '@/data/schemas/people';
import { clamp } from '@/sim/football/math';
import type { Protagonist } from '@/sim/members/types';

export function shiftIdeology(data: GameData, p: Protagonist, shift = 0, intensity = 0): void {
  const threshold = data.balance.ideology.axisShiftThreshold;
  p.ideology.intensity = Math.round(clamp(p.ideology.intensity + intensity, 0, 100));
  p.ideologyDrift += shift;
  let i = IDEOLOGY_AXES.indexOf(p.ideology.axis);
  while (p.ideologyDrift >= threshold && i < IDEOLOGY_AXES.length - 1) {
    p.ideologyDrift -= threshold;
    i += 1;
  }
  while (p.ideologyDrift <= -threshold && i > 0) {
    p.ideologyDrift += threshold;
    i -= 1;
  }
  // At the ends of the axis the drift cannot grow further.
  p.ideologyDrift = clamp(p.ideologyDrift, -threshold, threshold);
  p.ideology.axis = IDEOLOGY_AXES[i] ?? p.ideology.axis;
}
