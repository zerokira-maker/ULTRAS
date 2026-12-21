/**
 * View model of the questura and justice screen (sez. 19). Read-only.
 *   getJusticeView(world, data)   heat of the group and the protagonist, DASPO, record, legal fund, questore
 * Labels: law.case.<kind> (protagonist legal record), law.status.<open|closed> are UI keys of the screen.
 */
import { diffDays, type GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { fullName, getProtagonist } from '@/sim/members/people';
import { plannerGroup } from '@/sim/support/planBase';
import { strictChecks } from './heat';

export interface JusticeMemberRow {
  id: string;
  name: string;
  heat: number;
  daspoUntil: GameDate | null;
}

export interface JusticeView {
  protagonist: {
    heat: number;
    daspo: { from: GameDate; until: GameDate; reporting: boolean; daysLeft: number } | null;
    record: { id: string; kind: string; openedOn: GameDate; status: 'open' | 'closed'; months: number | null; reporting: boolean | null }[];
    personalMoney: number;
  };
  group: {
    name: string;
    heat: number;
    legalFund: number;
    treasury: number;
    strictChecks: boolean;
    lastSearch: GameDate | null;
  } | null;
  questore: { severity: number; since: GameDate; min: number; max: number };
  thresholds: { strictChecks: number; convocation: number; search: number };
  lastConvocation: GameDate | null;
  /** Hottest members of the group and those under DASPO, most heat first. */
  members: JusticeMemberRow[];
}

export function getJusticeView(world: World, data: GameData): JusticeView {
  const p = getProtagonist(world);
  const group = plannerGroup(world);
  const law = data.balance.law;
  const members: JusticeMemberRow[] = (group?.memberIds ?? [])
    .flatMap((id) => {
      const m = world.members[id];
      return m && m.id !== p.id && (m.status.heat >= 1 || m.status.daspo !== null) ? [m] : [];
    })
    .map((m) => ({ id: m.id, name: fullName(m), heat: Math.round(m.status.heat), daspoUntil: m.status.daspo?.until ?? null }))
    .sort((a, b) => b.heat - a.heat || (a.id < b.id ? -1 : 1))
    .slice(0, 12);
  const d = p.status.daspo;
  return {
    protagonist: {
      heat: Math.round(p.status.heat),
      daspo: d && d.until >= world.date ? { from: d.from, until: d.until, reporting: d.reporting, daysLeft: diffDays(world.date, d.until) } : null,
      record: p.legalRecord.map((c) => ({
        id: c.id,
        kind: c.kind,
        openedOn: c.openedOn,
        status: c.status,
        months: c.months ?? null,
        reporting: c.reporting ?? null,
      })),
      personalMoney: Math.round(p.personalMoney),
    },
    group: group
      ? {
          name: group.name,
          heat: Math.round(group.stats.heat),
          legalFund: Math.round(group.legalFund),
          treasury: Math.round(group.treasury),
          strictChecks: strictChecks(data, group),
          lastSearch: world.law.lastSearch[group.id] ?? null,
        }
      : null,
    questore: { severity: Math.round(world.law.questore.severity), since: world.law.questore.since, min: law.questore.min, max: law.questore.max },
    thresholds: { ...law.thresholds },
    lastConvocation: world.law.lastConvocation,
    members,
  };
}
