/** What is told about flags, drums and megaphones: only the group the protagonist belongs to or frequents (i18n equipMsg.<name>). */
import { pushMessage } from '@/core/inbox';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams } from '@/core/world';
import { EQUIPMENT } from '@/data/schemas/equipmentBalance';
import { fullName } from '@/sim/members/people';
import type { Units } from './equipment';
import { groupLeaderId, protagonistGroupId } from './queries';
import type { Group } from './types';

const MSG = 'equipMsg';

export const EQUIPMENT_MESSAGES = ['bought', 'broken', 'noMoney', 'noRoom'] as const;
export type EquipmentMessage = (typeof EQUIPMENT_MESSAGES)[number];

/** "flags and drums": the types of a list, most of them first. */
export const equipmentNamesKey = (units: Units): string =>
  `equipment.list.${[...EQUIPMENT].reverse().filter((type) => units[type] > 0).join('-')}`;
export const equipmentNames = (units: Units): string => `$t(${equipmentNamesKey(units)})`;

export function tellEquipment(ctx: SimContext, group: Group, name: EquipmentMessage, units: Units, params: TextParams = {}): void {
  const { world } = ctx;
  if (protagonistGroupId(world) !== group.id) return;
  const leader = world.members[groupLeaderId(group) ?? ''];
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: { group: group.name, what: equipmentNames(units), ...(leader && { leader: fullName(leader) }), ...params },
    ...(leader && leader.id !== world.protagonistId && { people: [{ id: leader.id, name: fullName(leader) }] }),
  });
}
