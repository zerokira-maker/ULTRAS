/**
 * M2 minimal group: ONE group for the followed club with the NPCs listed in
 * balance members.minimalGroup.composition (leader, board, supervisors...).
 * Still the default content of generateFollowedCurva (sim/curva/generate.ts)
 * until Sonnet's full curva generation (2-6 groups, sizes) replaces it.
 * Shows the generation pattern: createGroup -> generateNpcMember -> memberIds/roles
 * -> deriveGroupIdeology(resetHistory).
 */
import { addDays, year } from '@/core/date';
import type { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { clubDef } from '@/sim/football/defs';
import { roleDef } from '@/sim/career/roles';
import { deriveGroupIdeology } from '@/sim/ideology/group';
import { generateNpcMember } from '@/sim/members/generate';
import { createGroup } from './create';
import { newHq, type Group } from './types';

export function generateMinimalGroup(world: World, data: GameData, rng: Rng, clubId: string): Group {
  const club = clubDef(data, clubId);
  const cfg = data.balance.members.minimalGroup;
  const historic = data.world.groups.historic.find((g) => g.clubId === clubId);
  const startYear = year(world.date);
  const group = createGroup(world, data, {
    clubId,
    name: historic?.name ?? rng.pick(data.world.groups.namePatterns).replace('{city}', club.city),
    founded: historic?.founded ?? startYear - rng.int(cfg.foundedYearsAgo.min, cfg.foundedYearsAgo.max),
    colors: historic?.colors ?? [club.colors[0], club.colors[1]],
    stats: { ...cfg.stats },
    hq: cfg.hasHq ? newHq('small') : null,
    treasury: data.balance.economy.startingTreasury,
    legalFund: data.balance.economy.startingLegalFund,
  });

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
  deriveGroupIdeology(world, data, group, { resetHistory: true });
  return group;
}
