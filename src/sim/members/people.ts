/** Lookups over world.members. Never mutate the World from here. */
import type { World } from '@/core/world';
import type { Member, Protagonist } from './types';

export function getMember(world: World, id: string): Member {
  const m = world.members[id];
  if (!m) throw Object.assign(new Error(`Unknown member ${id}`), { errorKey: 'error.members.unknown' });
  return m;
}

export function hasMember(world: World, id: string): boolean {
  return world.members[id] !== undefined;
}

export function getProtagonist(world: World): Protagonist {
  return getMember(world, world.protagonistId) as Protagonist;
}

export function isProtagonist(world: World, id: string): boolean {
  return id === world.protagonistId;
}

export function fullName(m: Pick<Member, 'firstName' | 'lastName'>): string {
  return `${m.firstName} ${m.lastName}`;
}

/** True while injuryUntil is today or later. */
export function isInjured(m: Member, date: string): boolean {
  return m.status.injuryUntil !== null && m.status.injuryUntil >= date;
}
