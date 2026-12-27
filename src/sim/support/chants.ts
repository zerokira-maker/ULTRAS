/**
 * Chant library (sez. 20.2): knowledge of the curva, setlist bonus, live skill.
 *
 * Knowledge (0-100, world.chantKnowledge, default = chant.initialKnowledge): a new chant
 * is learned with use (balance matchday.chants.learnPerMatch for each chant of the
 * setlist at the end of a match, learnPerUse for each chant sung live).
 *
 * Setlist bonus on the support coordination term (0-1):
 *   bonus = setlistBonus * mean over the setlist of (itEffect * knowledge / 100)
 * Live skill of a chant (0-1): floor + (1 - floor) * knowledge/100 * fit, with
 *   fit = 1 - difficultyWeight * max(0, difficulty - singers level) / 20
 *   singers level = mean(Voice, Chant knowledge) of the present members (1-20).
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ChantDef } from '@/data/schemas/matchday';
import { clamp } from '@/sim/football/math';
import type { MatchdayPlan } from './types';

export function chantDef(data: GameData, id: string): ChantDef | undefined {
  return data.content.chants.chants.find((c) => c.id === id);
}

export function knowledgeOf(world: World, data: GameData, chantId: string): number {
  const stored = world.chantKnowledge[chantId];
  if (stored !== undefined) return stored;
  return chantDef(data, chantId)?.initialKnowledge ?? 0;
}

export function learnChant(world: World, data: GameData, chantId: string, amount: number): void {
  const cap = data.balance.matchday.chants.maxKnowledge;
  world.chantKnowledge[chantId] = clamp(knowledgeOf(world, data, chantId) + amount, 0, cap);
}

/** Setlist bonus (0-1) on the coordination term; 0 for an empty setlist. */
export function setlistBonus(world: World, data: GameData, setlist: readonly string[]): number {
  const c = data.balance.matchday.chants;
  let sum = 0;
  let n = 0;
  for (const id of setlist) {
    const def = chantDef(data, id);
    if (!def) continue;
    sum += (def.itEffect * knowledgeOf(world, data, id)) / 100;
    n += 1;
  }
  return n === 0 ? 0 : c.setlistBonus * (sum / n);
}

/**
 * Coordination bonus (0-1) of the drummers assigned in the plan (Rhythm of the assigned members), one per drum at
 * most. `regulars`: the drummers of the group, who already play: anybody else plays the drums they leave.
 */
export function drummerBonus(world: World, data: GameData, plan: MatchdayPlan, drums: number, regulars: readonly string[]): number {
  const needed = data.balance.support.coordination.drummersNeeded;
  const ids = plan.assignments.drummers;
  const added = ids.filter((id) => !regulars.includes(id)).length;
  const spare = Math.max(0, drums - Math.min(needed, regulars.length));
  const playing = Math.min(ids.length - added, drums) + Math.min(added, spare);
  let rhythm = 0;
  let n = 0;
  for (const id of ids) {
    const m = world.members[id];
    if (!m) continue;
    rhythm += m.attributes.rhythm;
    n += 1;
  }
  if (n === 0) return 0;
  return data.balance.matchday.chants.drummerBonus * Math.min(1, Math.min(n, playing) / needed) * (rhythm / n / 20);
}

/** Skill 0-1 of the curva singing a chant now. `singers` = mean(Voice, Chant knowledge) 1-20. */
export function chantSkill(world: World, data: GameData, def: ChantDef, singers: number): number {
  const c = data.balance.matchday.chants;
  const fit = clamp(1 - (c.difficultyWeight * Math.max(0, def.difficulty - singers)) / 20, 0.2, 1);
  const knowledge = knowledgeOf(world, data, def.id) / 100;
  return c.knowledgeFloor + (1 - c.knowledgeFloor) * knowledge * fit;
}
