/**
 * M2 minimal group: ONE group for the followed club with the NPCs listed in
 * balance members.minimalGroup.composition (leader, board, supervisors...).
 * M3 replaces this with the full curva generation (2-6 groups, sizes, sections).
 */
import { addDays, year } from '@/core/date';
import type { Rng } from '@/core/rng';
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubDef } from '@/sim/football/defs';
import { roleDef } from '@/sim/career/roles';
import { generateNpcMember } from '@/sim/members/generate';
import type { Group } from './types';

export function generateMinimalGroup(world: World, data: GameData, rng: Rng, clubId: string): Group {
  const club = clubDef(data, clubId);
  const cfg = data.balance.members.minimalGroup;
  const historic = data.world.groups.historic.find((g) => g.clubId === clubId);
  const startYear = year(world.date);
  const group: Group = {
    id: newId(world, 'grp'),
    clubId,
    name: historic?.name ?? rng.pick(data.world.groups.namePatterns).replace('{city}', club.city),
    founded: historic?.founded ?? startYear - rng.int(cfg.foundedYearsAgo.min, cfg.foundedYearsAgo.max),
    colors: historic?.colors ?? [club.colors[0], club.colors[1]],
    memberIds: [],
    roles: {},
    stats: { ...cfg.stats },
    hq: cfg.hasHq ? { level: 'small' } : null,
  };
  world.groups[group.id] = group;

  const maxYears = Math.max(0, startYear - group.founded);
  for (const { role, count } of cfg.composition) {
    const level = roleDef(data, role).level;
    for (let i = 0; i < count; i++) {
      const years = Math.min(maxYears, rng.int(level, level * 3 + 1));
      const m = generateNpcMember(world, data, rng, {
        groupId: group.id,
        roles: [role],
        city: club.city,
        joinedOn: addDays(world.date, -(years * 365 + rng.int(0, 300))),
        yearsInGroup: years,
      });
      group.memberIds.push(m.id);
      (group.roles[role] ??= []).push(m.id);
    }
  }
  return group;
}
