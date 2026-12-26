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

/** He has the money for it. What costs nothing (or is paid already) never stops him, not even in debt. */
export function canPay(p: Pick<Protagonist, 'personalMoney'>, cost: number): boolean {
  return cost <= 0 || p.personalMoney >= cost;
}

/** True while injuryUntil is today or later. */
export function isInjured(m: Member, date: string): boolean {
  return m.status.injuryUntil !== null && m.status.injuryUntil >= date;
}

/** True while a DASPO covers `date` (sez. 19): no stadium, behind-the-scenes work only. */
export function hasActiveDaspo(m: Pick<Member, 'status'>, date: string): boolean {
  return m.status.daspo !== null && m.status.daspo.from <= date && m.status.daspo.until >= date;
}
