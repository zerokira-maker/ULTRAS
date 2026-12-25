/**
 * Every June, after the assemblies, the other groups confirm the protagonist in the roles he holds for
 * the whole curva (balance curva.confirmation). Heads, no noise; on a tie he stays.
 */
import type { SimContext } from '@/core/system';
import { ROLE } from '@/data/schemas/content';
import { revokeRole } from '@/sim/career/appointments';
import { holdsOrImplies, roleDef } from '@/sim/career/roles';
import { getProtagonist } from '@/sim/members/people';
import { ownGroup, trustIn } from './common';
import { tell } from './news';
import { followedGroups } from './queries';

/** The spokesperson first: the capo ultras may need that role. */
const CURVA_ROLES = [ROLE.curvaSpokesperson, ROLE.capoUltras] as const;

export function confirmCurvaRoles(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.curva.confirmation;
  const p = getProtagonist(world);
  for (const roleId of CURVA_ROLES) {
    const group = ownGroup(world);
    if (!group || !p.roles.includes(roleId)) continue;
    const { anyRole } = roleDef(data, roleId).requires;
    if (anyRole.length > 0 && !anyRole.some((r) => holdsOrImplies(data, p, r))) {
      revokeRole(ctx, p.id, roleId);
      tell(ctx, 'lostSeat', { roleId }, { important: true });
      continue;
    }
    const ballots = followedGroups(world)
      .filter((g) => g.id !== group.id)
      .map((g) => cfg.base + trustIn(world, cfg, g, { groupId: group.id, memberId: p.id }) >= 0);
    const confirmed = ballots.filter(Boolean).length * 2 >= ballots.length;
    if (!confirmed) revokeRole(ctx, p.id, roleId);
    tell(ctx, `${confirmed ? 'confirmed' : 'lost'}.${roleId}`, { group: group.name }, { important: !confirmed });
  }
}
