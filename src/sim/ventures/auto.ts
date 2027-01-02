/**
 * Somebody who plays the stories by himself: for the tests and the tools only, the game never imports it.
 *   random   any move that can be made, any move of the finale
 *   method   follows the clues: the theory with the most of them, the cards of its ways to win, those ways first in the finale.
 *            It never reads the truth; what a move gives it takes from the data, under the theory it believes in
 *   path     knows the truth and goes for one way to win: proves that it can be walked
 * `rnd` decides between equals: the caller seeds it. Pure: it returns the next command, null when the week has nothing left.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { resultIndex, type FinaleMoveDef, type VentureDef, type VentureMoveDef } from '@/data/schemas/ventures';
import { finaleChance, finaleLeft } from './finale';
import { burned, chanceOf, heldCards, holds, moveBlock, ventureDef } from './rules';
import type { VentureRun } from './types';

export type AutoStyle = { kind: 'random' } | { kind: 'method' } | { kind: 'path'; key: string };
export type AutoCommand =
  | { type: 'acceptVenture' }
  | { type: 'ventureMove'; moveId: string }
  | { type: 'ventureSacrifice'; optionId: string }
  | { type: 'ventureFinaleMove'; moveId: string };

function best<T>(list: readonly T[], worth: (x: T) => number, rnd: () => number): T | null {
  let pick: T | null = null;
  let top = -Infinity;
  for (const x of list) {
    const w = worth(x) + rnd() * 1e-3;
    if (w > top) [pick, top] = [x, w];
  }
  return pick;
}

/** The theory most clues speak for. */
export function believed(def: VentureDef, run: VentureRun, rnd: () => number): string {
  const clues = def.cards.filter((c) => c.kind === 'clue' && c.points && holds(run, c.id));
  return best(def.truths, (t) => clues.reduce((sum, c) => sum + (c.points!.includes(t.id) ? 1 / c.points!.length : 0), 0), rnd)!.id;
}

const keysFor = (def: VentureDef, truth: string): FinaleMoveDef[] => def.finale.moves.filter((m) => m.kind === 'key' && m.truths!.includes(truth));

/** Cards worth having for these ways to win, and the cards and people that lead to them, with how much. */
function wishes(def: VentureDef, run: VentureRun, truth: string, keys: readonly FinaleMoveDef[]): { cards: Map<string, number>; people: Map<string, number> } {
  const cards = new Map<string, number>();
  const people = new Map<string, number>();
  const gone = burned(def, run, 'cards');
  const raise = (map: Map<string, number>, id: string, by: number) => map.set(id, Math.max(map.get(id) ?? 0, by));
  for (const k of keys) {
    const missing = k.needs.filter((c) => !holds(run, c));
    if (missing.some((c) => gone.has(c) || run.cards[c]?.lost)) continue;
    for (const c of missing) raise(cards, c, 6 - missing.length);
  }
  for (let depth = 0; depth < 3; depth++)
    for (const m of def.moves) {
      if (run.moves[m.id]?.ok) continue;
      const r = m.results[resultIndex(m, truth)];
      const worth = Math.max(0, ...(r?.gives ?? []).map((c) => cards.get(c) ?? 0), ...(r?.meets ?? []).map((p) => people.get(p) ?? 0)) * 0.7;
      if (worth <= 0) continue;
      for (const c of m.needs) if (!holds(run, c)) raise(cards, c, worth);
      if (m.person && !run.met.includes(m.person)) raise(people, m.person, worth);
    }
  return { cards, people };
}

function bestMove(world: World, data: GameData, def: VentureDef, run: VentureRun, open: readonly VentureMoveDef[], truth: string, keys: readonly FinaleMoveDef[], certain: boolean, rnd: () => number): VentureMoveDef | null {
  const { cards, people } = wishes(def, run, truth, keys);
  return best(
    open,
    (m) => {
      const r = m.results[resultIndex(m, truth)];
      let worth = 0.2 + (r?.count ?? 0) / 10;
      for (const c of r?.gives ?? []) {
        if (run.cards[c]) continue;
        const clue = def.cards.find((x) => x.id === c)?.kind === 'clue';
        worth += (cards.get(c) ?? 0) + (certain ? 0.2 : clue ? 2.5 : 0.5);
      }
      for (const p of r?.meets ?? []) if (!run.met.includes(p)) worth += (people.get(p) ?? 0) + (certain ? 0 : 1);
      return (worth * chanceOf(world, data, run, m)) / m.evenings;
    },
    rnd,
  );
}

function bestFinale(world: World, data: GameData, def: VentureDef, run: VentureRun, truth: string, first: string | null, rnd: () => number): FinaleMoveDef | null {
  const f = run.finale!;
  const cfg = data.balance.ventures.finale;
  const left = finaleLeft(def, run, f).filter((m) => m.kind !== 'key' || m.truths!.includes(truth));
  const keysLeft = left.filter((m) => m.kind === 'key').length;
  return best(
    left,
    (m) => {
      const chance = finaleChance(world, data, f, m);
      if (m.id === first) return 1000;
      if (m.aim === 'shield') return f.threat >= 55 ? 500 * chance : 1;
      if (m.aim === 'time') return f.minutes < 30 && f.turn < cfg.turns - 2 ? 300 : 0.5;
      if (m.kind === 'key') return 100 * chance;
      return (cfg.gain[m.kind] * chance) / (keysLeft > 0 ? 1 : Math.sqrt(m.minutes));
    },
    rnd,
  );
}

export function autoCommand(world: World, data: GameData, style: AutoStyle, rnd: () => number): AutoCommand | null {
  const run = world.ventures?.active;
  const def = run && ventureDef(data, run.id);
  if (!run || !def) return null;
  const any = <T>(list: readonly T[]): T | null => list[Math.floor(rnd() * list.length)] ?? null;
  const path = style.kind === 'path' ? def.finale.moves.find((m) => m.id === style.key)! : null;
  const truth = path ? run.truth : believed(def, run, rnd);
  const keys = path ? [path] : keysFor(def, truth);
  if (run.stage === 'offer') return { type: 'acceptVenture' };
  if (run.stage === 'sacrifice') {
    const wanted = new Set(keys.flatMap((k) => k.needs));
    const held = new Set(heldCards(run));
    const cost = (s: VentureDef['sacrifice'][number]) =>
      s.gives.filter((c) => !held.has(c)).reduce((n, c) => n + (wanted.has(c) ? 2 : 0.5), 0) - s.loses.filter((c) => held.has(c)).reduce((n, c) => n + (wanted.has(c) ? 3 : 0.5), 0);
    const option = style.kind === 'random' ? any(def.sacrifice) : best(def.sacrifice, cost, rnd);
    return { type: 'ventureSacrifice', optionId: option!.id };
  }
  if (run.stage === 'finale') {
    const left = finaleLeft(def, run, run.finale!);
    const m = style.kind === 'random' ? any(left) : (bestFinale(world, data, def, run, truth, path?.id ?? null, rnd) ?? any(left));
    return m && { type: 'ventureFinaleMove', moveId: m.id };
  }
  const open = def.moves.filter((m) => moveBlock(world, def, run, m).why === null);
  const m = style.kind === 'random' ? any(open) : bestMove(world, data, def, run, open, truth, keys, path !== null, rnd);
  return m && { type: 'ventureMove', moveId: m.id };
}
