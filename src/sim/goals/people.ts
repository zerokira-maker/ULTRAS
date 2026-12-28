/** Who the protagonist's goals are about: at the group's place he goes and talks to them (sim/career/level0.ts visitHub). */
import type { World } from '@/core/world';

export const goalPeople = (world: World): string[] => [...new Set(world.goals.active.flatMap((g) => Object.values(g.actors)))];
