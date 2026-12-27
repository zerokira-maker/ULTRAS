/**
 * Group factory: the ONLY way to create a detailed group (generation, splits,
 * foundations). Fills every M3 field with defaults from balance group.newGroup,
 * registers the group in world.groups and in its club's fanbase.
 *
 * Example (Sonnet's curva generation):
 *   const g = createGroup(world, data, { clubId, name, founded, colors,
 *     stats: { respect: 60, ... }, ideology: { axis: 'right', intensity: 40 } });
 *   // then generate members with generateNpcMember(..., { groupId: g.id, ... })
 *   // and finally deriveGroupIdeology(world, data, g, { resetHistory: true }).
 */
import type { World } from '@/core/world';
import { newId } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Ideology } from '@/data/schemas/people';
import { addGroupToFanbase } from '@/sim/curva/create';
import { newAccounts } from '@/sim/economy/accounts';
import { newFundraising } from '@/sim/economy/fundraising';
import { newMerch } from '@/sim/economy/merch';
import { axisPosition } from '@/sim/ideology/math';
import { startingInventory } from './inventory';
import type { Group, GroupStats, Headquarters } from './types';

export interface NewGroupInit {
  clubId: string;
  name: string;
  founded: number;
  /** Only for a group born in this career. */
  foundedOn?: string;
  colors: [string, string];
  stats?: Partial<GroupStats>;
  hq?: Headquarters | null;
  treasury?: number;
  legalFund?: number;
  baseMembers?: number;
  /** Starting line; derived from the members at the first monthly pass anyway. */
  ideology?: Ideology;
  splitFrom?: string | null;
}

export function createGroup(world: World, data: GameData, init: NewGroupInit): Group {
  const cfg = data.balance.group.newGroup;
  const ideology = init.ideology ?? {
    axis: 'apolitical',
    intensity: data.balance.ideology.members.defaultIntensity,
  };
  const group: Group = {
    id: newId(world, 'grp'),
    clubId: init.clubId,
    name: init.name,
    founded: init.founded,
    foundedOn: init.foundedOn ?? null,
    colors: [init.colors[0], init.colors[1]],
    memberIds: [],
    roles: {},
    stats: { ...cfg.stats, ...(init.stats ?? {}) },
    hq: init.hq ?? null,
    hqChangedOn: null,
    hqRefusedOn: null,
    baseMembers: init.baseMembers ?? 0,
    treasury: init.treasury ?? cfg.treasury,
    legalFund: init.legalFund ?? cfg.legalFund,
    ledger: [],
    ledgerSeasons: [],
    ideology: { ...ideology },
    ideologyPosition: axisPosition(ideology.axis),
    ideologyPush: { position: 0, intensity: 0, lastOn: null },
    factionIds: [],
    factionTension: 0,
    cohesionTerms: null,
    splitFrom: init.splitFrom ?? null,
    lastSplitOn: null,
    lastAssemblyOn: null,
    dissolvedOn: null,
    inventory: [],
    wear: { megaphone: 0, drum: 0, flag: 0 },
    equipmentToldOn: null,
    merch: newMerch(data),
    fundraising: newFundraising(),
    accounts: newAccounts(),
    historicBanner: { state: 'held', holder: null, since: null },
    capturedBanners: [],
  };
  group.inventory = startingInventory(data, group);
  world.groups[group.id] = group;
  addGroupToFanbase(world, data, init.clubId, group.id);
  return group;
}
