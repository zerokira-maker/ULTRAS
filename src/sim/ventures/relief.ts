/** What the stories change outside of themselves (world.ventures). Pure reads, neutral without one: the other systems import only this file. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';

type Now = Pick<World, 'ventures'>;

/** Times the people of our curva at home: Campo Nord is gone for good. */
export const lostGroundTurnout = (world: Now, data: GameData): number => (world.ventures?.lostGround ? data.balance.ventures.lostGround : 1);

/** Times the people who knock at his group, or at the one he frequents. */
export const venturePull = (world: Now): number => 1 + (world.ventures?.pull ?? 0);

/** People he has gathered for this away match, 0 for any other. */
export const gatheredFor = (world: Now, matchId: string): number => {
  const crowd = world.ventures?.crowd;
  return crowd?.matchId === matchId ? crowd.people : 0;
};
