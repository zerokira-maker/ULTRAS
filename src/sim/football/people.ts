/**
 * Generation of football people (footballers, presidents, coaches). All names
 * are generated from src/data/names (no real persons, sez. 4).
 */
import type { Rng } from '@/core/rng';
import type { GameDate } from '@/core/date';
import type { GameData } from '@/data/loader';
import type { Position } from '@/data/schemas/footballBalance';
import type { NamePool } from '@/data/schemas/world';
import { newId, type World } from '@/core/world';
import { clamp, normal } from './math';
import type { Coach, Footballer, NpcCharacter, President } from './types';

/** Fields of the World the generators need (lets the save migration reuse them). */
export type IdSource = Pick<World, 'nextId'>;

export interface GeneratedName {
  firstName: string;
  lastName: string;
  nationality: string;
}

/** Italian name with probability 1 - foreignShare, otherwise a weighted foreign pool. */
export function generateName(data: GameData, rng: Rng, foreignShare: number): GeneratedName {
  const pools: NamePool[] =
    rng.chance(foreignShare) && data.names.foreign.length > 0 ? data.names.foreign : data.names.it;
  const pool = rng.weighted(pools, (p) => p.weight);
  return { firstName: rng.pick(pool.given), lastName: rng.pick(pool.family), nationality: pool.nationality };
}

/** One NPC trait from balance staff.character, clamped to attributeScale. */
function attr(data: GameData, rng: Rng): number {
  const { character } = data.balance.football.staff;
  const scale = data.balance.football.attributeScale;
  return Math.round(clamp(normal(rng, character.mean, character.stdev), scale.min, scale.max));
}

export function generateCharacter(data: GameData, rng: Rng): NpcCharacter {
  return {
    ambition: attr(data, rng),
    patience: attr(data, rng),
    temper: attr(data, rng),
    integrity: attr(data, rng),
  };
}

export function generatePresident(world: IdSource, data: GameData, rng: Rng, appointedOn?: GameDate): President {
  const { presidentAge } = data.balance.football.staff;
  return {
    id: newId(world, 'npc'),
    ...generateName(data, rng, 0),
    age: rng.int(presidentAge.min, presidentAge.max),
    character: generateCharacter(data, rng),
    wealth: attr(data, rng),
    ...(appointedOn !== undefined && { appointedOn }),
  };
}

export function generateCoach(
  world: IdSource,
  data: GameData,
  rng: Rng,
  clubStrength: number,
  appointedOn: GameDate,
): Coach {
  const staff = data.balance.football.staff;
  return {
    id: newId(world, 'npc'),
    ...generateName(data, rng, staff.coachForeignShare),
    age: rng.int(staff.coachAge.min, staff.coachAge.max),
    character: generateCharacter(data, rng),
    quality: Math.round(
      clamp(
        clubStrength * staff.coachQualityPerStrength + normal(rng, 0, staff.coachQualityNoise),
        data.balance.football.attributeScale.min,
        data.balance.football.attributeScale.max,
      ),
    ),
    appointedOn,
  };
}

export function generateFootballer(
  world: IdSource,
  data: GameData,
  rng: Rng,
  opts: { clubId: string; clubStrength: number; tier: number; position: Position; young?: boolean },
): Footballer {
  const squad = data.balance.football.squad;
  const foreignShare = squad.foreignShareByTier[opts.tier - 1] ?? squad.foreignShareByTier.at(-1) ?? 0;
  const mean = opts.young ? squad.age.mean - 3 : squad.age.mean;
  return {
    id: newId(world, 'fb'),
    clubId: opts.clubId,
    ...generateName(data, rng, foreignShare),
    age: Math.round(clamp(normal(rng, mean, squad.age.stdev), squad.age.min, squad.age.max)),
    position: opts.position,
    rating: Math.round(
      clamp(
        normal(rng, opts.clubStrength + squad.keyRatingBonus, squad.ratingSpread),
        squad.ratingRange.min,
        squad.ratingRange.max,
      ),
    ),
    season: { apps: 0, goals: 0 },
  };
}
