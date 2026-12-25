/**
 * world.clubAffairs: created on first use (new games and older saves have none). Its first content
 * depends only on seed and club, so the screen can show it before the day that stores it.
 */
import { lotKey } from '@/core/lots';
import { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clamp, lot, normal } from '@/sim/football/math';
import { generateName } from '@/sim/football/people';
import type { ClubAffairs, ClubEpisode, Slo } from './types';

/** Own stream of a generated person: the engine RNG never moves for him. */
export function personRng(world: World, salt: string, ...parts: string[]): Rng {
  return Rng.fromSeed(Math.floor(lot(world.seed, salt, ...parts) * 0x1_0000_0000));
}

/** `parts`: what makes this one different from the others of the same game. */
export function makeSlo(world: World, data: GameData, ...parts: string[]): Slo {
  const rng = personRng(world, lotKey('club', 'slo'), world.followedClubId, ...parts);
  const { mean, stdev } = data.balance.club.slo;
  const { staff, attributeScale } = data.balance.football;
  return {
    id: ['slo', ...parts].join('-'),
    ...generateName(data, rng, 0),
    age: rng.int(staff.coachAge.min, staff.coachAge.max),
    openness: Math.round(clamp(normal(rng, mean, stdev), attributeScale.min, attributeScale.max)),
    since: world.date,
  };
}

export function freshAffairs(world: World, data: GameData): ClubAffairs {
  return {
    slo: makeSlo(world, data),
    request: null,
    agreements: [],
    nextRequestOn: null,
    restUntil: {},
    nextTalkOn: null,
    campaign: null,
    nextCampaignOn: null,
    nextPicketOn: null,
    protests: [],
    closure: null,
    story: [],
  };
}

export function clubAffairs(world: World, data: GameData): ClubAffairs {
  return (world.clubAffairs ??= freshAffairs(world, data));
}

export function tellStory(world: World, data: GameData, episode: Omit<ClubEpisode, 'date'>): void {
  const { story } = clubAffairs(world, data);
  story.push({ date: world.date, ...episode });
  const excess = story.length - data.balance.club.keep.episodes;
  if (excess > 0) story.splice(0, excess);
}

export const nameOf = (p: { firstName: string; lastName: string }): string => `${p.firstName} ${p.lastName}`;
