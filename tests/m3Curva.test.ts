/* eslint-disable @typescript-eslint/no-explicit-any -- raw save JSON reshaped between versions */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { createWorld } from '@/core/world';
import { groupBalanceSchema } from '@/data/schemas/groupBalance';
import { curvaGroups, followedCurvaGroupIds } from '@/sim/curva/queries';
import { roleCapacity, roleDef } from '@/sim/career/roles';
import { groupLeaderId, protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { pairIds } from '@/sim/members/relations';
import { realData } from './helpers';

const data = realData();

describe('generated followed curva', () => {
  const world = createWorld(21, data);
  const ids = followedCurvaGroupIds(world);

  it('has 2-6 detailed groups, the first one is the hegemon with ~70 members', () => {
    const cfg = data.balance.group.generation.followed;
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(ids.length).toBeLessThanOrEqual(6);
    const fb = world.fanbases[world.followedClubId]!;
    expect(fb.hegemonGroupId).toBe(ids[0]);
    const sizes = ids.map((id) => world.groups[id]!.memberIds.length);
    expect(sizes[0]).toBeGreaterThanOrEqual(cfg.hegemonMembers.min);
    expect(sizes[0]).toBeLessThanOrEqual(cfg.hegemonMembers.max);
    for (const s of sizes.slice(1)) {
      expect(s).toBeGreaterThanOrEqual(cfg.otherMembers.min);
      expect(s).toBeLessThanOrEqual(cfg.otherMembers.max);
    }
  });

  it('every group has a leader, coherent roles and capacities', () => {
    for (const id of ids) {
      const g = world.groups[id]!;
      expect(groupLeaderId(g)).not.toBeNull();
      for (const [roleId, holders] of Object.entries(g.roles)) {
        const cap = roleCapacity(roleDef(data, roleId), g);
        if (cap !== null) expect(holders.length).toBeLessThanOrEqual(cap);
        for (const h of holders) {
          expect(world.members[h]?.roles).toContain(roleId);
          expect(g.memberIds).toContain(h);
        }
      }
      for (const m of g.memberIds) expect(world.members[m]?.groupId).toBe(id);
    }
  });

  it('the protagonist frequents the hegemon (decision B)', () => {
    const p = getProtagonist(world);
    expect(p.career.affiliatedGroupId).toBe(world.fanbases[world.followedClubId]!.hegemonGroupId);
    expect(protagonistGroupId(world)).toBe(ids[0]);
  });

  it('group names are unique per club and relations stay in range', () => {
    const names = curvaGroups(world, world.followedClubId).map((g) => g.name);
    expect(new Set(names).size).toBe(names.length);
    for (const e of Object.values(world.relations)) {
      expect(e.value).toBeGreaterThanOrEqual(-100);
      expect(e.value).toBeLessThanOrEqual(100);
    }
    for (const key of Object.keys(world.relations)) {
      const [a, b] = pairIds(key);
      expect(world.members[a]).toBeDefined();
      expect(world.members[b]).toBeDefined();
    }
  });

  it('the other 99 clubs have lightweight curvas of 2-5 aggregate groups', () => {
    const cfg = data.balance.group.generation.aggregate;
    for (const club of data.world.clubs.clubs) {
      if (club.id === world.followedClubId) continue;
      const fb = world.fanbases[club.id]!;
      expect(fb.groupIds).toHaveLength(0);
      expect(fb.aggregateGroups.length).toBeGreaterThanOrEqual(cfg.groupCount.min);
      expect(fb.aggregateGroups.length).toBeLessThanOrEqual(cfg.groupCount.max);
      expect(fb.hegemonGroupId).toBeNull();
    }
  });
});

describe('determinism and symmetry of generation', () => {
  it('same seed = same people world, different seed = different', () => {
    const a = createWorld(5, data);
    const b = createWorld(5, data);
    expect(JSON.stringify(a.groups)).toBe(JSON.stringify(b.groups));
    expect(JSON.stringify(a.members)).toBe(JSON.stringify(b.members));
    expect(JSON.stringify(a.fanbases)).toBe(JSON.stringify(b.fanbases));
    expect(JSON.stringify(createWorld(6, data).groups)).not.toBe(JSON.stringify(a.groups));
  });

  it('the orientation is symmetric: no side of the axis is favoured', () => {
    let left = 0;
    let right = 0;
    let weighted = 0;
    let total = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = createWorld(seed, data);
      for (const fb of Object.values(w.fanbases)) {
        for (const g of fb.aggregateGroups) {
          if (g.ideologyPosition < 0) left += 1;
          if (g.ideologyPosition > 0) right += 1;
          weighted += g.ideologyPosition * g.ideology.intensity;
          total += g.ideology.intensity;
        }
      }
      for (const m of Object.values(w.members)) {
        if (m.id === w.protagonistId) continue;
        if (m.ideology.axis === 'left' || m.ideology.axis === 'far_left') left += 1;
        if (m.ideology.axis === 'right' || m.ideology.axis === 'far_right') right += 1;
      }
    }
    expect(Math.abs(left - right) / (left + right)).toBeLessThan(0.12);
    expect(Math.abs(weighted / total)).toBeLessThan(0.15);
  });

  it('the schema rejects asymmetric position weights', () => {
    const bad = structuredClone(data.balance.group);
    bad.generation.ideology.positionWeights = [1, 2, 3, 4, 5];
    expect(groupBalanceSchema.safeParse(bad).success).toBe(false);
  });
});

describe('long run stability', () => {
  it('10 seasons keep every number inside its limits', { timeout: 240_000 }, () => {
    const engine = GameEngine.newGame(9, data);
    const caps = data.balance.group.size.maxDetailedMembers;
    let worst = 0;
    for (let day = 0; day < 365 * 10; day++) {
      const t = performance.now();
      engine.advanceOneDay();
      worst = Math.max(worst, performance.now() - t);
      if (day % 90 !== 0) continue;
      checkWorld(engine.world as any);
    }
    checkWorld(engine.world as any);
    // Spec: < 200 ms per day on desktop; the bound is loose because the suite runs in parallel.
    expect(worst).toBeLessThan(1000);

    function checkWorld(w: ReturnType<typeof createWorld>) {
      const active = Object.values(w.groups).filter((g) => !g.dissolvedOn);
      expect(active.length).toBeLessThanOrEqual(14);
      const p = protagonistGroupId(w);
      for (const g of active) {
        const cap = p === g.id ? caps.protagonistGroup : caps.otherGroups;
        expect(g.memberIds.length).toBeLessThanOrEqual(cap + 5);
        expect(g.baseMembers).toBeLessThan(2000);
        expect(g.treasury).toBeGreaterThanOrEqual(0);
        expect(g.treasury).toBeLessThan(500_000);
        expect(Number.isFinite(g.legalFund)).toBe(true);
        for (const v of Object.values(g.stats)) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(100);
        }
      }
      expect(Object.keys(w.members).length).toBeLessThan(2500);
      expect(Object.keys(w.relations).length).toBeLessThan(40_000);
      for (const m of Object.values(w.members)) {
        for (const v of Object.values(m.attributes)) {
          expect(v).toBeGreaterThanOrEqual(1);
          expect(v).toBeLessThanOrEqual(20);
        }
        expect(m.status.respect).toBeGreaterThanOrEqual(0);
        expect(m.status.respect).toBeLessThanOrEqual(100);
      }
      for (const e of Object.values(w.relations)) expect(Math.abs(e.value)).toBeLessThanOrEqual(100);
    }
  });
});
