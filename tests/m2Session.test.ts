import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { INBOX_KINDS, type World } from '@/core/world';
import { SAVE_FORMAT } from '@/save/version';
import { createSaveFile, parseSaveFile } from '@/save/saveFile';
import { contentTextKeys } from '@/data/contentRefs';
import { hasTextKey } from '@/data/textCatalog';
import { ANY_ATTRIBUTE_KEYS, IDEOLOGY_AXES, RISK_HINTS } from '@/data/schemas/people';
import { APPLICATION_BLOCKERS } from '@/sim/career/promotion';
import { getCareerOptions, getMatchPlans, getTasksView } from '@/sim/career/views';
import { getDecision } from '@/sim/events/views';
import { getProtagonist } from '@/sim/members/people';
import itJson from '@/i18n/it.json';
import { answerPending, realData } from './helpers';

const SETUP = { protagonist: { firstName: 'Test', lastName: 'Tifoso', age: 24, occupation: 'worker' } };

/**
 * Scripted career: every Continue stop resolves decisions (first available
 * choice), picks task approaches, plans to attend every match from the curva,
 * visits the hub, applies for membership when possible and reads the inbox.
 */
function act(engine: GameEngine): void {
  const w = engine.world as World;
  const d = engine.data;
  for (const m of w.inbox) {
    if (m.kind === 'decision' && !m.resolved) {
      const choice = getDecision(w, d, m.id)?.choices.find((c) => c.available);
      if (choice) engine.dispatch({ type: 'resolveDecision', messageId: m.id, choiceId: choice.id });
    }
  }
  for (const t of getTasksView(w, d).active) {
    const a = t.approaches.find((x) => x.available);
    if (t.approachId === null && a)
      engine.dispatch({ type: 'chooseTaskApproach', taskId: t.id, approachId: a.id });
  }
  for (const plan of getMatchPlans(w, d, 5)) {
    if (!plan.explicit) engine.dispatch({ type: 'planMatch', matchId: plan.matchId, attend: true });
  }
  engine.dispatch({ type: 'visitHub' });
  const options = getCareerOptions(w, d);
  for (const r of options.roles) {
    if (r.blockers.length === 0) engine.dispatch({ type: 'applyForRole', roleId: r.roleId });
  }
  for (const m of w.inbox) if (!m.read) engine.dispatch({ type: 'markMessageRead', messageId: m.id });
}

function play(seed: number, days: number, from?: GameEngine): GameEngine {
  const engine = from ?? GameEngine.newGame(seed, realData(), {}, SETUP);
  if (!from) {
    engine.dispatch({ type: 'setStandPosition', position: 'curva-core' });
    act(engine);
  }
  let elapsed = 0;
  while (elapsed < days) {
    // Offers the script did not take up would hold Continue: turn them down.
    while (answerPending(engine));
    elapsed += engine.continue().daysAdvanced;
    act(engine);
  }
  return engine;
}

describe('M2 career session', () => {
  it('is deterministic with a sequence of decisions, tasks and actions', () => {
    const a = play(2024, 300);
    const b = play(2024, 300);
    expect(a.world.date).toBe(b.world.date);
    expect(a.stateHash()).toBe(b.stateHash());
    const p = getProtagonist(a.world as World);
    expect(p.attendance.career).toBeGreaterThan(10);
    expect(Object.keys(a.world.events.history).length).toBeGreaterThan(0);
    expect(p.career.roleHistory.length).toBeGreaterThan(1);
  });

  it('save + load mid-career does not change the outcome', () => {
    const straight = play(77, 200);
    const half = play(77, 100);
    const json = JSON.stringify(createSaveFile(half.exportWorld()));
    let engine = GameEngine.fromWorld(parseSaveFile(JSON.parse(json)).world, realData());
    while (engine.world.date < straight.world.date) engine = play(0, 1, engine);
    expect(engine.world.date).toBe(straight.world.date);
    expect(engine.stateHash()).toBe(straight.stateHash());
  });
});

describe('save migration v2 -> v3', () => {
  it('adds a deterministic default protagonist and the M2 state', () => {
    const engine = GameEngine.newGame(11, realData());
    engine.continue();
    const v2 = engine.exportWorld() as unknown as Record<string, unknown>;
    for (const k of ['members', 'protagonistId', 'groups', 'news', 'flags', 'events', 'textMemory'])
      delete v2[k];
    const raw = () => JSON.parse(JSON.stringify({ format: SAVE_FORMAT, version: 2, world: v2 }));
    const a = parseSaveFile(raw()).world;
    const b = parseSaveFile(raw()).world;
    expect(a).toEqual(b);
    expect(a.date).toBe(engine.world.date);
    expect(a.rngState).toEqual(engine.world.rngState);
    const p = getProtagonist(a);
    expect(p.roles).toEqual(['occasional-fan']);
    expect(p.career.startedOn).toBe(a.date);
    expect(Object.keys(a.groups).length).toBeGreaterThanOrEqual(1);
    const resumed = GameEngine.fromWorld(a, realData());
    expect(resumed.continue().daysAdvanced).toBeGreaterThan(0);
  });
});

describe('M2 text keys', () => {
  const data = realData();

  it('every key needed by events, tasks and roles exists in it.json', () => {
    const missing = contentTextKeys(data).filter((k) => !hasTextKey(data.text, k));
    expect(missing).toEqual([]);
  });

  it('variant groups are numbered v1..vN', () => {
    const bad: string[] = [];
    for (const [key, n] of Object.entries(data.text.variants)) {
      const node = key
        .split('.')
        .reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], itJson) as Record<string, unknown>;
      for (let i = 1; i <= n; i++)
        if (!Object.keys(node).some((k) => k === `v${i}` || k.startsWith(`v${i}_`))) bad.push(`${key}.v${i}`);
    }
    expect(bad).toEqual([]);
  });

  it('dynamic keys exist (attributes, blockers, stands, occupations, ideology, risk, inbox kinds)', () => {
    const keys = [
      ...ANY_ATTRIBUTE_KEYS.map((k) => `attribute.${k}`),
      ...APPLICATION_BLOCKERS.map((b) => `error.career.${b}`),
      ...Object.keys(data.balance.career.standPositions).map((s) => `career.stand.${s}`),
      ...Object.keys(data.balance.career.occupations).map((o) => `career.occupation.${o}`),
      ...IDEOLOGY_AXES.map((a) => `ideology.axis.${a}`),
      ...RISK_HINTS.map((r) => `risk.${r}`),
      ...INBOX_KINDS.map((k) => `inbox.kind.${k}`),
    ];
    expect(keys.filter((k) => !hasTextKey(data.text, k))).toEqual([]);
  });
});
