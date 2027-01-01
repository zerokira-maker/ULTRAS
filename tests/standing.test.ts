/**
 * Values that go back to normal (M7, block 1): group heat decays in proportion to itself
 * (balance law.heat.weeklyDecayGroup), public image, club relation, respect and reputation
 * drift every month (balance group.drift). Numbers always come from the balance files.
 */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { round1 } from '@/sim/football/math';
import { protagonistGroupId } from '@/sim/group/queries';
import { clubTarget, driftStanding } from '@/sim/group/standing';
import { groupSystem } from '@/sim/group/system';
import type { Group } from '@/sim/group/types';
import { decayHeat } from '@/sim/law/heat';
import { getProtagonist } from '@/sim/members/people';
import { answerPending, dataWith, realData, testContext } from './helpers';

const real = realData();
const drift = real.balance.group.drift;
const groupDecay = real.balance.law.heat.weeklyDecayGroup;

const ownGroup = (world: World): Group => world.groups[protagonistGroupId(world)!]!;
const clubRelations = (world: World, g: Group) => world.clubs[g.clubId]!.relationWithGroups;

function setup(seed = 5) {
  const ctx = testContext(real, seed);
  return { ctx, world: ctx.world, g: ownGroup(ctx.world) };
}

describe('group heat: weekly decay in proportion', () => {
  it('the hotter the group, the more it loses', () => {
    const { world, g } = setup();
    for (const heat of [90, 50, 20]) {
      g.stats.heat = heat;
      decayHeat(world, real);
      expect(g.stats.heat).toBe(round1(heat - Math.max(groupDecay.min, heat * groupDecay.rate)));
    }
  });

  it('loses at least the minimum and stops at 0', () => {
    const { world, g } = setup();
    g.stats.heat = 1;
    decayHeat(world, real);
    expect(g.stats.heat).toBe(round1(1 - Math.max(groupDecay.min, groupDecay.rate)));
    g.stats.heat = groupDecay.min / 2;
    decayHeat(world, real);
    expect(g.stats.heat).toBe(0);
    decayHeat(world, real);
    expect(g.stats.heat).toBe(0);
    g.stats.heat = 5;
    for (let i = 0; i < 100; i++) decayHeat(world, real);
    expect(g.stats.heat).toBe(0);
  });
});

describe('monthly drift of the group standing', () => {
  it('public image and club relation move towards their target from both sides', () => {
    const { world, g } = setup();
    const rel = clubRelations(world, g);
    for (const image of [0, 100]) {
      g.stats.publicImage = image;
      driftStanding(world, real, g);
      expect(g.stats.publicImage).toBe(round1(image + (drift.publicImage.target - image) * drift.publicImage.rate));
    }
    for (const value of [-100, 100]) {
      rel[g.id] = value;
      driftStanding(world, real, g);
      expect(rel[g.id]).toBe(round1(value + (clubTarget(real, g) - value) * drift.clubRelation.rate));
    }
  });

  it('respect and reputation lose only what is above the threshold', () => {
    const { world, g } = setup();
    for (const key of ['respect', 'reputation'] as const) {
      const { above, rate } = drift[key];
      g.stats[key] = 100;
      driftStanding(world, real, g);
      expect(g.stats[key]).toBe(round1(100 - (100 - above) * rate));
      for (const low of [above, above - 1, 0]) {
        g.stats[key] = low;
        driftStanding(world, real, g);
        expect(g.stats[key], `${key} ${low}`).toBe(low);
      }
    }
  });

  it('a missing club relation is not created', () => {
    const { world, g } = setup();
    delete clubRelations(world, g)[g.id];
    driftStanding(world, real, g);
    expect(g.id in clubRelations(world, g)).toBe(false);
  });

  it('every value reaches its target: rounding never stops it on the way, even with a slow rate', () => {
    const slow = dataWith((d) => {
      for (const cfg of Object.values(d.balance.group.drift)) cfg.rate = 0.01;
    });
    for (const data of [real, slow]) {
      for (const start of [0, 100]) {
        const { world, g } = setup();
        const rel = clubRelations(world, g);
        g.stats.publicImage = start;
        g.stats.respect = 100;
        g.stats.reputation = 100;
        rel[g.id] = start === 0 ? -100 : 100;
        for (let i = 0; i < 1000; i++) driftStanding(world, data, g);
        expect(g.stats.publicImage).toBe(drift.publicImage.target);
        expect(rel[g.id]).toBe(clubTarget(data, g));
        expect(g.stats.respect).toBe(drift.respect.above);
        expect(g.stats.reputation).toBe(drift.reputation.above);
      }
    }
  });

  it('runs once at the end of the month, for active groups only', () => {
    const { ctx, world, g } = setup();
    const other = Object.values(world.groups).find((x) => x.id !== g.id)!;
    other.dissolvedOn = world.date;
    for (const x of [g, other]) x.stats.publicImage = 0;
    groupSystem.onMonthEnd!(ctx);
    expect(g.stats.publicImage).toBe(round1(drift.publicImage.target * drift.publicImage.rate));
    expect(other.stats.publicImage).toBe(0);
  });
});

describe('a career already started, with the values stuck at the limits', () => {
  it('loads and comes back to normal by itself', async () => {
    const before = GameEngine.newGame(31, real);
    for (let i = 0; i < 5; i++) before.advanceOneDay();
    const saved = ownGroup(before.world as World);
    Object.assign(saved.stats, { heat: 90, publicImage: 0, respect: 100, reputation: 100 });
    clubRelations(before.world as World, saved)[saved.id] = -100;

    const file = await importSaveFile(await exportSaveFile(createSaveFile(before.exportWorld())));
    const engine = GameEngine.fromWorld(file.world, real);
    const world = engine.world as World;
    const g = ownGroup(world);
    expect(g.stats).toMatchObject({ heat: 90, publicImage: 0, respect: 100, reputation: 100 });
    // Six weeks of real play before the first match: nothing happens, everything calms down.
    while (world.date < '2026-08-18') engine.advanceOneDay();
    expect(g.stats.heat).toBeLessThan(70);
    // The season would bring new episodes: three more quiet weeks (nine in all).
    for (let i = 0; i < 3; i++) decayHeat(world, real);
    expect(g.stats.heat).toBeLessThan(55);
    expect(g.stats.publicImage).toBeGreaterThan(0);
    expect(clubRelations(world, g)[g.id]).toBeGreaterThan(-100);
    expect(g.stats.respect).toBeLessThan(100);
    expect(g.stats.reputation).toBeLessThan(100);
  });
});

describe('three seasons with a season ticket', () => {
  it.each([101, 202])('the group is not always in the sights of the police (seed %i)', (seed) => {
    const engine = GameEngine.newGame(seed, real);
    const world = engine.world as World;
    const heats: number[] = [];
    while (world.date < '2029-07-01') {
      getProtagonist(world).career.seasonTicketSeason = world.season;
      answerPending(engine);
      engine.advanceOneDay();
      const g = ownGroup(world);
      heats.push(g.stats.heat);
      const values = [...Object.values(g.stats), clubRelations(world, g)[g.id] ?? 0];
      expect(values.every(Number.isFinite), world.date).toBe(true);
    }
    const mean = heats.reduce((a, b) => a + b, 0) / heats.length;
    expect(mean).toBeLessThan(60);
  }, 120_000);
});
