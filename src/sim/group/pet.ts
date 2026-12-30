/**
 * The animal of the group: a few messages a season, just for a laugh. It touches nothing else: it draws from dice of
 * its own, and its messages do not use the ids of the engine, so the world is the same with or without it.
 */
import { addDays, type GameDate } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import { Rng } from '@/core/rng';
import type { SimContext, SimSystem } from '@/core/system';
import { resolveText } from '@/core/text';
import type { PetsFile } from '@/data/schemas/pets';
import { lot } from '@/sim/football/math';
import { protagonistGroupId } from './queries';

export interface PetState {
  /** Id in data/content/pets.json. */
  id: string;
  since: GameDate;
  /** Day of the next message. */
  nextOn: GameDate;
  /** Variants of pet.<id>.note already told: none comes back before all of them have been. */
  told: number[];
}

type Pet = PetsFile['pets'][number];

const textKey = (pet: Pet, text: string): string => `pet.${pet.id}.${text}`;

/** The engine with dice of its own. */
function quietContext(ctx: SimContext): SimContext {
  const { world } = ctx;
  const seed = Math.floor(lot(world.seed, world.date, lotKey('pets', 'dice')) * 0xffffffff);
  return { ...ctx, date: world.date, rng: Rng.fromSeed(seed) };
}

function nextDay(ctx: SimContext): GameDate {
  const { min, max } = ctx.data.content.pets.daysBetweenNotes;
  return addDays(ctx.world.date, ctx.rng.int(min, max));
}

function tell(ctx: SimContext, pet: Pet, title: string, bodyKey: string): void {
  pushMessage(ctx, {
    id: `pet-${ctx.world.date}`,
    kind: 'info',
    titleKey: resolveText(ctx, textKey(pet, title)),
    bodyKey,
    params: { pet: pet.name },
  });
}

function arrive(ctx: SimContext): void {
  const { world, data } = ctx;
  const pet = ctx.rng.pick(data.content.pets.pets);
  world.pet = { id: pet.id, since: world.date, nextOn: nextDay(ctx), told: [] };
  tell(ctx, pet, 'arrival.title', resolveText(ctx, textKey(pet, 'arrival.body')));
}

function tellNote(ctx: SimContext, state: PetState): void {
  const { data } = ctx;
  state.nextOn = nextDay(ctx);
  const pet = data.content.pets.pets.find((p) => p.id === state.id);
  if (!pet) return;
  const key = textKey(pet, 'note');
  const all = Array.from({ length: data.text.variants[key] ?? 0 }, (_, i) => i + 1);
  if (all.length === 0) return;
  if (all.every((n) => state.told.includes(n))) state.told = [];
  const picked = ctx.rng.pick(all.filter((n) => !state.told.includes(n)));
  state.told.push(picked);
  tell(ctx, pet, 'title', `${key}.v${picked}`);
}

export const petSystem: SimSystem = {
  id: 'pet',
  onDayStart(ctx) {
    const { world, data } = ctx;
    if (!protagonistGroupId(world)) return;
    if (!world.pet) {
      if (world.date >= addDays(data.balance.time.startDate, data.content.pets.arrivesAfterDays)) arrive(quietContext(ctx));
    } else if (world.date >= world.pet.nextOn) tellNote(quietContext(ctx), world.pet);
  },
};
