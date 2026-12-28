import 'fake-indexeddb/auto';
import { bandOf } from '@/ui/components/bands';
import { describe, expect, it } from 'vitest';
import it_ from '@/i18n/it.json';
import { UltrasDb } from '@/save/db';
import { SaveStore } from '@/save/saveStore';
import type { MemberRowView2 } from '@/sim/group/views';
import {
  MEMBER_SORT_DEFAULT_DIR,
  MEMBER_SORT_KEYS,
  NO_FILTER,
  allowedDiscipline,
  filterMembers,
  hiddenText,
  levelsOf,
  nextSort,
  sortMembers,
} from '@/ui/screens/group/logic';
import { SCREENS, uiStore } from '@/ui/uiStore';
import { createSimService } from '@/worker/simService';
import { realData } from './helpers';

const row = (over: Partial<MemberRowView2>): MemberRowView2 => ({
  id: 'm',
  name: 'Mario Rossi',
  gender: 'm',
  age: 30,
  roleId: 'card-holder',
  level: 1,
  respect: 10,
  morale: 50,
  attachment: 50,
  availability: 80,
  relation: 0,
  factionKind: null,
  axis: 'apolitical',
  yearsInGroup: 2,
  homeAttendance: 0,
  injured: false,
  suspended: false,
  historic: false,
  isProtagonist: false,
  ...over,
});

describe('members table logic', () => {
  const rows = [
    row({ id: 'a', name: 'Àlvaro Bianchi', level: 4, respect: 60, factionKind: 'oldGuard' }),
    row({ id: 'b', name: 'Bruno Neri', level: 1, respect: 20, injured: true }),
    row({ id: 'c', name: 'Carlo Verdi', level: 2, respect: 35, factionKind: 'youth' }),
  ];

  it('filters by name (accent-insensitive), level, faction and availability', () => {
    expect(filterMembers(rows, { ...NO_FILTER, query: 'alvaro' }).map((r) => r.id)).toEqual(['a']);
    expect(filterMembers(rows, { ...NO_FILTER, level: 2 }).map((r) => r.id)).toEqual(['c']);
    expect(filterMembers(rows, { ...NO_FILTER, faction: 'none' }).map((r) => r.id)).toEqual(['b']);
    expect(filterMembers(rows, { ...NO_FILTER, faction: 'youth' }).map((r) => r.id)).toEqual(['c']);
    expect(filterMembers(rows, { ...NO_FILTER, onlyUnavailable: true }).map((r) => r.id)).toEqual(['b']);
    expect(levelsOf(rows)).toEqual([1, 2, 4]);
  });

  it('sorts by every column and flips the direction on a second click', () => {
    for (const key of MEMBER_SORT_KEYS) {
      const asc = sortMembers(rows, { key, dir: 'asc' }).map((r) => r.id);
      const desc = sortMembers(rows, { key, dir: 'desc' }).map((r) => r.id);
      expect(asc).toHaveLength(3);
      expect(new Set(asc).size).toBe(3);
      expect(desc).toHaveLength(3);
    }
    expect(sortMembers(rows, { key: 'respect', dir: 'desc' }).map((r) => r.id)).toEqual(['a', 'c', 'b']);
    const first = nextSort({ key: 'name', dir: 'asc' }, 'respect', MEMBER_SORT_DEFAULT_DIR.respect);
    expect(first).toEqual({ key: 'respect', dir: 'desc' });
    expect(nextSort(first, 'respect', 'desc')).toEqual({ key: 'respect', dir: 'asc' });
  });

  it('shows unknown hidden attributes as a range with "?"', () => {
    expect(hiddenText({ value: 12, min: 12, max: 12 })).toBe('12');
    expect(hiddenText({ value: null, min: 8, max: 13 })).toBe('8-13?');
  });

  it('keeps the colour bands total and lists the allowed discipline in order', () => {
    expect([0, 25, 50, 70, 95].map((v) => bandOf(v, 'percent'))).toEqual(['poor', 'low', 'mid', 'good', 'high']);
    expect(allowedDiscipline({ warn: true, suspend: false, demote: true, expel: true })).toEqual([
      'warn',
      'demote',
      'expel',
    ]);
  });
});

describe('navigation and texts of the M3 screens', () => {
  it('the new screens are in the navigation with a label', () => {
    for (const s of ['members', 'orgchart', 'curva']) {
      expect(SCREENS).toContain(s);
      expect((it_ as { nav: Record<string, string> }).nav[s]).toBeTruthy();
    }
    expect(SCREENS.at(-1)).toBe('saves');
    uiStore.getState().openMember('mem-1', 'grp-1');
    expect(uiStore.getState()).toMatchObject({ screen: 'members', memberId: 'mem-1', groupId: 'grp-1' });
    uiStore.getState().setScreen('group');
    expect(uiStore.getState()).toMatchObject({ groupId: null, memberId: null });
  });
});

describe('simService M3 queries', () => {
  it('serves the group, members, org chart and curva views', async () => {
    const service = createSimService({
      loadData: realData,
      store: new SaveStore(new UltrasDb('m3-ui-service')),
    });
    await expect(service.getGroupDetail()).rejects.toThrow('error.noGame');
    await service.newGame(2);
    const group = await service.getGroupDetail();
    const table = await service.getMembersTable();
    expect(table.rows).toHaveLength(group.size.detailed);
    const profile = await service.getMemberProfile(table.rows[0]!.id);
    expect(profile.hidden.honesty).toBeDefined();
    const org = await service.getOrgChart();
    expect(org.roles.length).toBeGreaterThan(10);
    const curva = await service.getCurva();
    expect(curva.groups.length).toBeGreaterThanOrEqual(2);
    const res = await service.dispatch({ type: 'setGroupLine', position: 1, intensity: 0 });
    expect(res.result).toMatchObject({ ok: false, errorKey: 'error.group.notMember' });
  });
});
