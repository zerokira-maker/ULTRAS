/**
 * The desk: which outlet tells a news item, and what it says of our group. Formulas: header of
 * src/data/schemas/mediaBalance.ts (OUTLETS, `tone`). Pure: seed, news id, keys, scope and state;
 * lots only. Used by pushNews and by the save migration: light imports only.
 */
import { lotKey } from '@/core/lots';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { OutletDef } from '@/data/schemas/mediaBalance';
import { clamp, lot } from '@/sim/football/math';
import type { Group } from '@/sim/group/types';
import type { NewsScope } from './news';
import type { NewsTone } from './types';
import { eloquence, voiceOf } from './who';

/** `bodyKey` is the resolved one: a text that names an outlet is told by it, whatever the scope. */
export function outletFor(
  data: GameData,
  seed: number,
  item: { id: string; bodyKey: string; scope: NewsScope },
): OutletDef {
  const { outlets, pins } = data.world.outlets;
  const pinned = outlets.find((o) => o.id === pins[item.bodyKey]);
  if (pinned) return pinned;
  const desk = outlets.filter((o) => o.scope === item.scope);
  let left = lot(seed, item.id, lotKey('media', 'outlet')) * desk.reduce((sum, o) => sum + o.weight, 0);
  return desk.find((o) => (left -= o.weight) < 0) ?? (desk.at(-1) as OutletDef);
}

/** What the text says of us; null: it is not about our group. */
export function leanOf(data: GameData, key: string): NewsTone | null {
  return data.world.outlets.topics.find((t) => key.startsWith(t.prefix))?.lean ?? null;
}

/** How the outlet feels about our group today, before the text: `luck` 0..1. */
export function pressScore(
  world: World,
  data: GameData,
  group: Group,
  outlet: OutletDef,
  luck: number,
): number {
  const cfg = data.balance.media.tone;
  return (
    cfg.outlet * outlet.stance +
    (cfg.image * (group.stats.publicImage - data.balance.media.neutralImage)) / 50 -
    (cfg.ideology * group.ideology.intensity) / 100 +
    cfg.skill * eloquence(world, voiceOf(world, data, group)) +
    cfg.noise * (2 * luck - 1)
  );
}

/** `key` is the base key of the news. */
export function toneFor(
  world: World,
  data: GameData,
  group: Group | null,
  item: { id: string; key: string },
  outlet: OutletDef,
): NewsTone | null {
  const lean = leanOf(data, item.key);
  if (lean === null || !group) return null;
  const { shiftAt } = data.balance.media.tone;
  const score = pressScore(world, data, group, outlet, lot(world.seed, item.id, lotKey('media', 'tone')));
  const step = score >= shiftAt ? 1 : score <= -shiftAt ? -1 : 0;
  return clamp(lean + step, -1, 1) as NewsTone;
}
