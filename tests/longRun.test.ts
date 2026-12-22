import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { answerPending, realData } from './helpers';

const SEASONS = 20;
const SEED = 4242;

/** True when the value (any depth) contains NaN or an infinite number. */
function hasNonFinite(value: unknown, seen = new Set<unknown>()): string | null {
  if (typeof value === 'number') return Number.isFinite(value) ? null : String(value);
  if (value === null || typeof value !== 'object' || seen.has(value)) return null;
  seen.add(value);
  for (const [k, v] of Object.entries(value)) {
    const bad = hasNonFinite(v, seen);
    if (bad !== null) return `${k}=${bad}`;
  }
  return null;
}

/** All systems of M0-M5 active (default SYSTEM_ORDER). Continue until `seasons` seasons have passed. */
function run(seed: number, seasons: number, onSeason1?: (e: GameEngine) => void): GameEngine {
  const engine = GameEngine.newGame(seed, realData());
  let probed = false;
  const target = `${2026 + seasons}-07-01`;
  let guard = 0;
  while (engine.world.date < target && guard++ < 400 * seasons) {
    answerPending(engine);
    const res = engine.continue();
    if (!probed && onSeason1 && engine.world.date >= '2027-07-01') {
      probed = true;
      onSeason1(engine);
    }
    for (const m of res.snapshot.inbox) {
      if (!m.read) engine.dispatch({ type: 'markMessageRead', messageId: m.id });
    }
  }
  return engine;
}

describe('long run: 20 seasons with every system active', () => {
  let bytesSeason1 = 0;
  const first = run(SEED, SEASONS, (e) => {
    bytesSeason1 = JSON.stringify(e.world).length;
  });

  it('runs to the target date without errors and keeps the world finite', () => {
    const world = first.world as World;
    expect(world.date >= `${2026 + SEASONS}-07-01`).toBe(true);
    expect(world.football.history).toHaveLength(SEASONS);
    expect(hasNonFinite(world)).toBeNull();
  });

  it('keeps group and member counts plausible', () => {
    const world = first.world as World;
    const groups = Object.values(world.groups);
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) expect(g.memberIds.length, g.id).toBeLessThan(150);
    const members = Object.keys(world.members).length;
    // Initial world: 5 groups, ~164 members (observed ~186 after one season, ~164 after 20).
    expect(members).toBeLessThan(500);
    expect(groups.length).toBeLessThan(20);
    expect(world.members[world.protagonistId]).toBeDefined();
  });

  it('bounds the growth of the news, message and event logs', () => {
    const world = first.world as World;
    expect(world.news.length).toBeLessThanOrEqual(300);
    expect(first.getSnapshot().inbox.length).toBeLessThan(1000);
    // Memory-growth proxy: the serialized state at season 20 stays within 2x of season 1 (observed ~1.24x).
    expect(bytesSeason1).toBeGreaterThan(0);
    expect(JSON.stringify(world).length).toBeLessThan(bytesSeason1 * 2);
  });

  it('is deterministic for the same seed', () => {
    const second = run(SEED, SEASONS);
    expect(second.world.date).toBe(first.world.date);
    expect(second.stateHash()).toBe(first.stateHash());
  });
}, 600_000);
