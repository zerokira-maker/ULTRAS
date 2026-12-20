/* eslint-disable @typescript-eslint/no-explicit-any -- raw save JSON reshaped between versions */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { CURVA_REGEN_FLAG } from '@/sim/curva/generate';
import { pairIds } from '@/sim/members/relations';
import { migrateWorld, type RawWorld } from '@/save/migrations';
import { v3ToV4 } from '@/save/migrations/v3-to-v4';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { CURRENT_SAVE_VERSION } from '@/save/version';
import { realData } from './helpers';

/** Turns a current world back into the v3 (M2) shape. */
function toV3(world: Record<string, any>): RawWorld {
  const w = structuredClone(world);
  for (const m of Object.values(w.members) as any[]) {
    m.relations = {};
    if (m.id !== w.protagonistId) delete m.ideology;
    else delete m.knowledge;
    delete m.ideologyDrift;
    delete m.life;
    delete m.historic;
    delete m.leftOn;
    delete m.status.attachment;
  }
  for (const [key, edge] of Object.entries(w.relations) as [string, { value: number }][]) {
    const [a, b] = pairIds(key);
    w.members[a].relations[b] = edge.value;
    w.members[b].relations[a] = edge.value;
  }
  const p = w.members[w.protagonistId];
  p.ideologyDrift = 0;
  delete p.career.proposals;
  delete p.career.splitOffer;
  delete p.career.votes;
  for (const g of Object.values(w.groups) as any[]) {
    for (const k of [
      'baseMembers',
      'treasury',
      'legalFund',
      'ideology',
      'ideologyPosition',
      'ideologyPush',
      'factionIds',
      'factionTension',
      'cohesionTerms',
      'splitFrom',
      'lastSplitOn',
      'lastAssemblyOn',
      'dissolvedOn',
    ])
      delete g[k];
  }
  delete w.relations;
  delete w.factions;
  delete w.fanbases;
  w.treasury = 777;
  return w;
}

describe('save v3 -> v4', () => {
  it('converts relations, ideology, treasury and builds the fanbases', () => {
    const engine = GameEngine.newGame(5, realData());
    const current = engine.exportWorld();
    const v3 = toV3(current as unknown as Record<string, unknown>);
    const migrated = v3ToV4.migrate(v3) as any;
    for (const [k, e] of Object.entries(current.relations)) expect(migrated.relations[k]).toEqual(e);
    expect(migrated.treasury).toBeUndefined();
    const p = migrated.members[migrated.protagonistId];
    expect(p.ideology).toEqual(current.members[current.protagonistId]!.ideology);
    expect(p.relations).toBeUndefined();
    expect(p.career.proposals).toEqual([]);
    const affiliated = p.career.affiliatedGroupId;
    expect(migrated.groups[affiliated].treasury).toBe(777);
    expect(migrated.groups[affiliated].legalFund).toBe(realData().balance.economy.startingLegalFund);
    for (const m of Object.values(migrated.members) as any[]) {
      expect(m.ideology).toBeDefined();
      expect(m.status.attachment).toBeGreaterThanOrEqual(0);
    }
    expect(Object.keys(migrated.fanbases)).toHaveLength(realData().world.clubs.clubs.length);
    expect(migrated.fanbases[migrated.followedClubId].groupIds).toContain(affiliated);
    expect(migrated.fanbases[migrated.followedClubId].hegemonGroupId).toBe(affiliated);
    expect(migrated.flags[CURVA_REGEN_FLAG]).toBeUndefined();
    // Deterministic, and the migrated world runs.
    expect(JSON.stringify(v3ToV4.migrate(v3))).toBe(JSON.stringify(migrated));
    const resumed = GameEngine.fromWorld(
      parseSaveFile({ format: 'ultras-save', version: 3, world: v3 }).world,
      realData(),
    );
    for (let i = 0; i < 40; i++) resumed.advanceOneDay();
    expect(resumed.world.date > current.date).toBe(true);
  });

  it('a v1 save migrates through every step to the current version', () => {
    const engine = GameEngine.newGame(8, realData());
    const file = createSaveFile(engine.exportWorld());
    expect(file.version).toBe(CURRENT_SAVE_VERSION);
    const v1 = {
      seed: 8,
      rngState: file.world.rngState,
      date: file.world.date,
      season: file.world.season,
      nextId: 1,
      treasury: 500,
      inbox: [],
      agenda: [],
      settings: file.world.settings,
    };
    const w = migrateWorld(v1, 1) as any;
    expect(w.relations).toBeDefined();
    expect(w.fanbases[w.followedClubId].groupIds.length).toBeGreaterThan(0);
    expect(() => parseSaveFile({ format: 'ultras-save', version: 1, world: v1 })).not.toThrow();
  });
});

describe('M3 long run', () => {
  it('two seasons run clean: bounded groups, factions and relations, sane stats', () => {
    const engine = GameEngine.newGame(2024, realData());
    for (let i = 0; i < 730; i++) engine.advanceOneDay();
    const w = engine.world;
    const caps = realData().balance.group.size.maxDetailedMembers;
    for (const g of Object.values(w.groups)) {
      expect(g.memberIds.length).toBeLessThanOrEqual(caps.protagonistGroup);
      expect(g.stats.cohesion).toBeGreaterThanOrEqual(0);
      expect(g.stats.cohesion).toBeLessThanOrEqual(100);
      expect(g.baseMembers).toBeLessThan(2000);
      for (const id of g.memberIds) expect(w.members[id]?.groupId).toBe(g.id);
      if (!g.dissolvedOn) expect(g.cohesionTerms).not.toBeNull();
    }
    for (const f of Object.values(w.factions))
      for (const id of f.memberIds) expect(w.members[id]?.factionId).toBe(f.id);
    for (const key of Object.keys(w.relations)) {
      const [a, b] = pairIds(key);
      expect(w.members[a] && w.members[b]).toBeTruthy();
    }
    expect(Object.keys(w.members).length).toBeLessThan(1000);
  });
});
