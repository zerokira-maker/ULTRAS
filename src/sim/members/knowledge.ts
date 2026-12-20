/**
 * Gradual reveal of hidden attributes (sez. 10 "nascosti", like FM). The observer
 * is the protagonist: Protagonist.knowledge[memberId] = 0-100, gained monthly
 * (balance members.knowledge):
 *   + sameGroup            if the member is in the protagonist's (affiliated) group
 *   + |relation| * relationFactor
 *   + supervisorBonus      if the member supervises the protagonist's primary role
 *
 * hiddenAttributeView(): exact value once knowledge >= revealAt[key]; before, a
 * range of width round(maxRangeWidth * (1 - knowledge / revealAt[key])) that
 * contains the value at a stable, non-centred offset (no RNG: lot()).
 * UI: show `value` when not null, otherwise "min-max".
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { HiddenKey } from '@/data/schemas/people';
import { clamp, lot } from '@/sim/football/math';
import { memberLevel, primaryRole } from '@/sim/career/roles';
import { protagonistGroupId, supervisorFor } from '@/sim/group/queries';
import { getProtagonist } from './people';
import { pairIds } from './relations';
import { ATTRIBUTE_MAX, ATTRIBUTE_MIN } from './growth';

export function updateKnowledge(world: World, data: GameData): void {
  const cfg = data.balance.members.knowledge;
  const p = getProtagonist(world);
  const gain: Record<string, number> = {};
  const gid = protagonistGroupId(world);
  const group = gid ? world.groups[gid] : undefined;
  if (group) {
    for (const id of group.memberIds) if (id !== p.id) gain[id] = cfg.sameGroup;
    const sup = supervisorFor(data, group, memberLevel(data, p) >= 1 ? primaryRole(p) : null, [p.id]);
    if (sup) gain[sup] = (gain[sup] ?? 0) + cfg.supervisorBonus;
  }
  for (const [key, edge] of Object.entries(world.relations)) {
    const [a, b] = pairIds(key);
    if (a !== p.id && b !== p.id) continue;
    const other = a === p.id ? b : a;
    gain[other] = (gain[other] ?? 0) + Math.abs(edge.value) * cfg.relationFactor;
  }
  for (const [id, g] of Object.entries(gain)) {
    if (!world.members[id] || g <= 0) continue;
    p.knowledge[id] = Math.round(clamp((p.knowledge[id] ?? 0) + g, 0, 100) * 10) / 10;
  }
}

export interface HiddenAttributeView {
  /** Exact value, or null while still uncertain. */
  value: number | null;
  min: number;
  max: number;
}

export function hiddenAttributeView(
  world: World,
  data: GameData,
  memberId: string,
  key: HiddenKey,
): HiddenAttributeView {
  const m = world.members[memberId];
  if (!m) throw Object.assign(new Error(`Unknown member ${memberId}`), { errorKey: 'error.members.unknown' });
  const value = m.hidden[key];
  if (memberId === world.protagonistId) return { value, min: value, max: value };
  const cfg = data.balance.members.knowledge;
  const k = getProtagonist(world).knowledge[memberId] ?? 0;
  const reveal = cfg.revealAt[key];
  if (k >= reveal) return { value, min: value, max: value };
  const width = Math.round(cfg.maxRangeWidth * (1 - k / reveal));
  const min = clamp(value - Math.floor(width * lot(memberId, key)), ATTRIBUTE_MIN, ATTRIBUTE_MAX);
  return { value: null, min, max: clamp(min + width, ATTRIBUTE_MIN, ATTRIBUTE_MAX) };
}
