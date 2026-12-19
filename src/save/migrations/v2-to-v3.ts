import { getGameData } from '@/data';
import type { World } from '@/core/world';
import { generatePeopleWorld } from '@/sim/career/setup';
import { emptyEventsState } from '@/sim/events/types';
import type { RawWorld, SaveMigration } from './types';

/**
 * v2 (M1) -> v3 (M2): adds the people world and the event/text state.
 * The protagonist is the default one (no setup existed before M2), generated
 * from the save's seed with the same stream as a new game, so a given save
 * always migrates to the same protagonist. His career starts on the save's date.
 * The main RNG state is untouched.
 */
export const v2ToV3: SaveMigration = {
  from: 2,
  description: 'Add protagonist, minimal group, news, flags, events and text memory',
  migrate(raw: RawWorld): RawWorld {
    const data = getGameData();
    const world = structuredClone(raw) as unknown as World;
    world.members = {};
    world.protagonistId = '';
    world.groups = {};
    world.news = [];
    world.flags = {};
    world.events = emptyEventsState();
    world.textMemory = {};
    generatePeopleWorld(world, data);
    return world as unknown as RawWorld;
  },
};
