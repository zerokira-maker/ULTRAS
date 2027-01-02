import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { IDEOLOGY_AXES } from '@/data/schemas/people';
import { applyFriction } from '@/sim/ideology/effects';
import { deriveGroupIdeology, pushGroupIdeology } from '@/sim/ideology/group';
import {
  axisPosition,
  friction,
  ideologyDistance,
  mirrorAxis,
  positionAxis,
  radialStep,
  symmetricRound,
} from '@/sim/ideology/math';
import { setRelation } from '@/sim/members/relations';
import { dataWithContent, testContext } from './helpers';
import { buildGroup } from './m3helpers';

describe('ideology math', () => {
  it('positions, distance and symmetric rounding', () => {
    expect(IDEOLOGY_AXES.map(axisPosition)).toEqual([-2, -1, 0, 1, 2]);
    expect(symmetricRound(0.5)).toBe(1);
    expect(symmetricRound(-0.5)).toBe(-1);
    expect(Object.is(symmetricRound(-0.2), 0)).toBe(true);
    expect(positionAxis(-1.5)).toBe('far_left');
    expect(positionAxis(1.5)).toBe('far_right');
    for (const a of IDEOLOGY_AXES) expect(mirrorAxis(mirrorAxis(a))).toBe(a);
    expect(ideologyDistance({ axis: 'far_left', intensity: 0 }, { axis: 'right', intensity: 100 })).toBe(3);
    expect(radialStep(1.2, 0.5, false)).toBeCloseTo(1.7);
    expect(radialStep(-1.2, 0.5, false)).toBeCloseTo(-1.7);
    expect(radialStep(0.3, 1, true)).toBe(0);
    expect(radialStep(0, 1, false)).toBe(0);
  });

  it('friction depends only on distance and intensities', () => {
    const ctx = testContext();
    const group = { ideologyPosition: 1, ideology: { axis: 'right' as const, intensity: 80 } };
    const mirrored = { ideologyPosition: -1, ideology: { axis: 'left' as const, intensity: 80 } };
    const f = friction(ctx.data, { axis: 'far_left', intensity: 50 }, group);
    expect(f).toBeGreaterThan(0);
    expect(friction(ctx.data, { axis: 'far_right', intensity: 50 }, mirrored)).toBe(f);
    expect(friction(ctx.data, { axis: 'right', intensity: 100 }, group)).toBe(0);
    const cfg = ctx.data.balance.ideology.friction;
    const expected =
      (3 / 4) *
      ((cfg.groupIntensityWeight * 80 + cfg.memberIntensityWeight * 50) /
        (cfg.groupIntensityWeight + cfg.memberIntensityWeight) /
        100);
    expect(f).toBeCloseTo(expected, 10);
  });
});

describe('group ideology', () => {
  it('is derived from the influential members, weighted by intensity', () => {
    const ctx = testContext();
    const { group, leader, members } = buildGroup(ctx, 4, { ideology: { axis: 'apolitical', intensity: 0 } });
    leader.ideology = { axis: 'far_right', intensity: 90 };
    leader.status.respect = 90;
    for (const m of members) m.ideology = { axis: 'left', intensity: 10 };
    deriveGroupIdeology(ctx.world, ctx.data, group, { resetHistory: true });
    expect(group.ideologyPosition).toBeGreaterThan(1);
    expect(group.ideology.axis).toBe('far_right');
    // History: one month later with an opposite membership the line moves only a little.
    leader.ideology = { axis: 'far_left', intensity: 90 };
    deriveGroupIdeology(ctx.world, ctx.data, group);
    expect(group.ideologyPosition).toBeGreaterThan(0.5);
  });

  it('a push hurts only the members it moves away from, then respects the cooldown', () => {
    const ctx = testContext();
    const { group, leader, members } = buildGroup(ctx, 2, { ideology: { axis: 'right', intensity: 60 } });
    deriveGroupIdeology(ctx.world, ctx.data, group, { resetHistory: true });
    const [moderate, hard] = members as [(typeof members)[0], (typeof members)[0]];
    moderate.ideology = { axis: 'apolitical', intensity: 60 };
    hard.ideology = { axis: 'far_right', intensity: 60 };
    const before = {
      mod: moderate.status.attachment,
      hard: hard.status.attachment,
      leader: leader.status.attachment,
    };
    expect(pushGroupIdeology(ctx, group.id, { position: 1, intensity: 10 }, leader.id)).toEqual({ ok: true });
    expect(moderate.status.attachment).toBeLessThan(before.mod);
    expect(hard.status.attachment).toBe(before.hard);
    expect(leader.status.attachment).toBe(before.leader);
    expect(pushGroupIdeology(ctx, group.id, { position: 1, intensity: 0 }, leader.id)).toMatchObject({
      errorKey: 'error.group.pushCooldown',
    });
  });

  it('misaligned members lose morale and attachment every month', () => {
    const ctx = testContext();
    const { group, members } = buildGroup(ctx, 1, { ideology: { axis: 'far_right', intensity: 90 } });
    deriveGroupIdeology(ctx.world, ctx.data, group, { resetHistory: true });
    const m = members[0]!;
    m.ideology = { axis: 'far_left', intensity: 90 };
    const morale = m.status.morale;
    applyFriction(ctx.world, ctx.data, group);
    expect(m.status.morale).toBeLessThan(morale);
  });
});

/* ---------------------------------------------------------- mirror symmetry */

function mirrorPos(x: number): number {
  return x === 0 ? 0 : -x;
}

/** Mirrors every ideology of the world in place (far_left <-> far_right, left <-> right). */
function mirrorWorld(w: World): World {
  for (const m of Object.values(w.members)) {
    m.ideology.axis = mirrorAxis(m.ideology.axis);
    m.ideologyDrift = mirrorPos(m.ideologyDrift);
  }
  for (const g of Object.values(w.groups)) {
    g.ideology.axis = mirrorAxis(g.ideology.axis);
    g.ideologyPosition = mirrorPos(g.ideologyPosition);
    g.ideologyPush.position = mirrorPos(g.ideologyPush.position);
  }
  for (const f of Object.values(w.factions)) f.ideologyPosition = mirrorPos(f.ideologyPosition);
  for (const f of w.formerMembers ?? []) f.ideology.axis = mirrorAxis(f.ideology.axis);
  for (const fb of Object.values(w.fanbases)) {
    fb.aggregate.ideology.axis = mirrorAxis(fb.aggregate.ideology.axis);
    fb.aggregate.ideologyPosition = mirrorPos(fb.aggregate.ideologyPosition);
    for (const g of fb.aggregateGroups) {
      g.ideology.axis = mirrorAxis(g.ideology.axis);
      g.ideologyPosition = mirrorPos(g.ideologyPosition);
    }
  }
  for (const r of w.banners?.rebirths ?? []) {
    r.ideology.axis = mirrorAxis(r.ideology.axis);
    r.ideologyPosition = mirrorPos(r.ideologyPosition);
  }
  return w;
}

describe('mirror symmetry (sez. 14.1: no side of the axis is favoured)', () => {
  it('a mirrored world evolves exactly as the mirror of the original over a full year', () => {
    // No content events/tasks: content may legitimately target an axis; the engine must not.
    const data = dataWithContent([], []);
    const base = GameEngine.newGame(77, data);
    const world = base.exportWorld();
    // A politicized, uneven curva: strong positions on both sides, two groups, hostile pairs.
    const ctx = { ...testContext(data, 77), world } as ReturnType<typeof testContext>;
    const extra = buildGroup(ctx, 12, { ideology: { axis: 'right', intensity: 70 } });
    const axes = ['far_left', 'left', 'right', 'far_right', 'apolitical'] as const;
    Object.values(world.members).forEach((m, i) => {
      m.ideology = { axis: axes[i % axes.length]!, intensity: (i * 37) % 101 };
    });
    for (let i = 0; i + 1 < extra.members.length; i += 2)
      setRelation(world, extra.members[i]!.id, extra.members[i + 1]!.id, i % 4 === 0 ? 70 : -50);
    for (const g of Object.values(world.groups)) deriveGroupIdeology(world, data, g, { resetHistory: true });

    const a = GameEngine.fromWorld(world, data);
    const b = GameEngine.fromWorld(mirrorWorld(structuredClone(world)), data);
    for (let i = 0; i < 366; i++) {
      a.advanceOneDay();
      b.advanceOneDay();
    }
    const left = a.exportWorld();
    const right = mirrorWorld(b.exportWorld());
    expect(Object.keys(left.groups).length).toBeGreaterThanOrEqual(2);
    // Something ideological actually happened.
    expect(JSON.stringify(left.groups)).not.toBe(JSON.stringify(world.groups));
    expect(GameEngine.fromWorld(right, data).stateHash()).toBe(a.stateHash());
  });
});
