import { z } from 'zod';
import { idSchema } from './common';

/**
 * src/data/content/pets.json: the animals a group can take in (sim/group/pet.ts). Pure colour, no effect on the game.
 * To add one: an entry here and its texts pet.<id>.arrival.title, pet.<id>.arrival.body, pet.<id>.title and
 * pet.<id>.note (variant groups; {pet} is the name).
 */
export const petsFileSchema = z.object({
  /** Days from the start of the game to the day it turns up. */
  arrivesAfterDays: z.number().int().min(0),
  /** Between one message and the next: about 140 days make 2 or 3 a season. */
  daysBetweenNotes: z
    .object({ min: z.number().int().min(1), max: z.number().int().min(1) })
    .refine((d) => d.max >= d.min, { message: 'max must be >= min' }),
  pets: z
    .array(z.object({ id: idSchema, name: z.string().min(1) }))
    .min(1)
    .refine((pets) => new Set(pets.map((p) => p.id)).size === pets.length, { message: 'Duplicate pet id' }),
});

export type PetsFile = z.infer<typeof petsFileSchema>;
