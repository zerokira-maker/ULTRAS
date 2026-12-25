/**
 * Every text the game generates must render cleanly in both languages: no `$t(...)`,
 * no `{placeholder}`, no raw i18n key, no date as it is stored (2026-09-30). Texts are taken from the real simulation and
 * rendered with the app's own i18n setup.
 */
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { executeCommand } from '@/core/commands';
import { GameEngine } from '@/core/engine';
import type { TextParams } from '@/core/world';
import { initI18n, LANGUAGES } from '@/i18n';
import { assignRole } from '@/sim/career/roles';
import { assignTask } from '@/sim/career/tasks';
import { getTasksView } from '@/sim/career/views';
import { applyClash } from '@/sim/clashes/consequences';
import { buildClashContext } from '@/sim/clashes/open';
import { CLASH_RESOLUTIONS } from '@/data/schemas/clashesBalance';
import { getDecision } from '@/sim/events/views';
import { getMatchChronicle } from '@/sim/football/chronicleView';
import { allMatches } from '@/sim/football/state';
import { addMemberToGroup, removeMemberFromGroup } from '@/sim/group/membership';
import { protagonistGroupId } from '@/sim/group/queries';
import { assignDaspo } from '@/sim/law/justice';
import { getProtagonist } from '@/sim/members/people';
import { setRivalry } from '@/sim/rivals/relations';
import { rivalsSystem } from '@/sim/rivals/system';
import { TIE_FACTORS } from '@/sim/rivals/types';
import { decidePrescriptions, ensureTripPlan } from '@/sim/trips/plan';
import { buildGroup } from './m3helpers';
import { answerPending, dataWith, realData, testContext } from './helpers';

interface Text {
  source: string;
  key: string;
  params?: TextParams | undefined;
}

/** Collects texts, one per source + key + params. */
class Texts {
  private readonly seen = new Map<string, Text>();

  add(source: string, key: string | undefined, params?: TextParams): void {
    if (!key) return;
    this.seen.set(`${source}|${key}|${JSON.stringify(params ?? {})}`, { source, key, params });
  }

  all(): Text[] {
    return [...this.seen.values()];
  }
}

function problemsOf(rendered: string, key: string): string | null {
  if (rendered.includes('$t(')) return 'unresolved $t()';
  if (/\{[^{}]*\}/.test(rendered)) return 'unresolved placeholder';
  if (rendered === key || /^[a-z]+(\.[A-Za-z0-9_-]+)+$/.test(rendered)) return 'raw key';
  if (rendered.includes('returned an object instead of string')) return 'variant not picked';
  if (/\d{4}-\d{2}-\d{2}/.test(rendered)) return 'raw date';
  return null;
}

/** One line per broken (language, key, problem), with an example of the output. */
function broken(texts: Text[]): string[] {
  const out = new Map<string, string>();
  for (const lng of LANGUAGES) {
    const t = i18next.getFixedT(lng);
    for (const { source, key, params } of texts) {
      const rendered = String(t(key, params ?? {}));
      const problem = problemsOf(rendered, key);
      if (!problem) continue;
      const id = `${lng} ${source} ${key.replace(/\.v\d+$/, '')}: ${problem}`;
      if (!out.has(id)) out.set(id, `${id} -> ${rendered.slice(0, 160)}`);
    }
  }
  return [...out.values()].sort();
}

function collectState(engine: GameEngine, texts: Texts): void {
  const { world, data } = engine;
  const snapshot = engine.getSnapshot();
  for (const m of snapshot.inbox) {
    texts.add('inbox', m.titleKey, m.params);
    texts.add('inbox', m.bodyKey, m.params);
    texts.add('resolution', m.resolution?.textKey, m.params);
    const d = getDecision(world, data, m.id);
    if (!d) continue;
    for (const c of d.choices) texts.add('choice', c.textKey, d.params);
    if (d.eventId.startsWith('clash.'))
      texts.add('clashFacts', `inboxExt.clashFacts.${d.eventId.slice('clash.'.length)}`, d.params);
  }
  for (const n of world.news) {
    texts.add('news', n.titleKey, n.params);
    texts.add('news', n.bodyKey, n.params);
  }
  for (const a of world.agenda) texts.add('agenda', a.labelKey, a.params);
  for (const task of getTasksView(world, data).active) {
    texts.add('task', task.titleKey, task.params);
    texts.add('task', task.bodyKey, task.params);
    for (const a of task.approaches) texts.add('approach', a.textKey, task.params);
  }
}

beforeAll(async () => {
  await initI18n('it');
});

describe('generated texts render cleanly', () => {
  it('inbox, news, decisions and tasks over two seasons', () => {
    const texts = new Texts();
    for (const seed of [11, 4242]) {
      const engine = GameEngine.newGame(seed, realData());
      for (let guard = 0; engine.world.date < '2028-07-01' && guard < 800; guard++) {
        collectState(engine, texts);
        answerPending(engine);
        engine.continue();
      }
      collectState(engine, texts);
    }
    expect(texts.all().length).toBeGreaterThan(200);
    expect(broken(texts.all())).toEqual([]);
  }, 300_000);

  it('the messages of every clash resolution', () => {
    const texts = new Texts();
    const data = realData();
    for (const resolution of CLASH_RESOLUTIONS) {
      const ctx = testContext(data, 8);
      const groupId = protagonistGroupId(ctx.world)!;
      const opponentClubId = data.world.clubs.clubs.find((c) => c.id !== ctx.world.followedClubId)!.id;
      const context = buildClashContext(ctx, { place: 'station', opponentClubId }, groupId);
      applyClash(
        ctx,
        { id: 'clash-test', context, groupChoice: 'avoid', resolution, powers: null, odds: 0, stance: null },
        ctx.rng,
      );
      for (const m of ctx.world.inbox) {
        texts.add('inbox', m.titleKey, m.params);
        texts.add('inbox', m.bodyKey, m.params);
      }
      for (const n of ctx.world.news) {
        texts.add('news', n.titleKey, n.params);
        texts.add('news', n.bodyKey, n.params);
      }
    }
    expect(broken(texts.all())).toEqual([]);
  });

  it('the messages of the motions on our twinnings, with every reason of a refusal', () => {
    const texts = new Texts();
    const keys = new Set<string>();
    for (const base of [50, -50])
      for (const role of ['external-relations-head', 'group-leader'])
        for (const type of ['proposeTwinning', 'breakTie'])
          for (const value of [45, 85]) {
            const data = dataWith((d) => {
              d.balance.rivals.twinning.answer.base = base;
              Object.assign(d.balance.rivals.twinning.vote, { twin: base, break: base });
            });
            const ctx = testContext(data, 8);
            const p = getProtagonist(ctx.world);
            const { group } = buildGroup(ctx, 10);
            addMemberToGroup(ctx.world, p.id, group.id);
            assignRole(ctx.world, data, p.id, role, group.id);
            const clubId = data.world.clubs.clubs.find((c) => c.id !== ctx.world.followedClubId)!.id;
            setRivalry(ctx.world, data, ctx.world.followedClubId, clubId, value);
            executeCommand(ctx, { type, clubId });
            const { motion } = ctx.world.diplomacy ?? {};
            if (motion) {
              ctx.setDate(motion.dueOn);
              rivalsSystem.onDayStart!(ctx);
            }
            for (const m of ctx.world.inbox) {
              keys.add(m.titleKey.replace(/\.title.*$/, ''));
              const reasons = m.params.reason
                ? TIE_FACTORS.map((f) => ({ ...m.params, reason: String(m.params.reason).replace(/[a-z]+\)$/, `${f})`) }))
                : [m.params];
              for (const params of reasons) {
                texts.add('inbox', m.titleKey, params);
                texts.add('inbox', m.bodyKey, params);
              }
            }
          }
    expect(keys.size).toBe(8);
    expect(broken(texts.all())).toEqual([]);
  });

  it('every task message and the DASPO notice', () => {
    const ctx = testContext(realData(), 3);
    const p = getProtagonist(ctx.world);
    if (p.groupId) removeMemberFromGroup(ctx, p.id, 'switched');
    const { group } = buildGroup(ctx, 10);
    addMemberToGroup(ctx.world, p.id, group.id);
    assignRole(ctx.world, ctx.data, p.id, 'card-holder', group.id);
    p.career.affiliatedGroupId = group.id;
    for (const def of ctx.data.tasks) {
      p.career.tasks = [];
      assignTask(ctx, def.id, { force: true });
    }
    assignDaspo(ctx, p.id, { gravity: 0.5, months: 6 }, () => ctx.rng.float());
    const texts = new Texts();
    for (const m of ctx.world.inbox) {
      texts.add('inbox', m.titleKey, m.params);
      texts.add('inbox', m.bodyKey, m.params);
    }
    expect(texts.all().length).toBeGreaterThan(ctx.data.tasks.length);
    expect(broken(texts.all())).toEqual([]);
  });

  it('the trip prescriptions message with every measure', () => {
    const data = dataWith((d) => {
      const p = d.balance.trips.prescriptions;
      for (const m of [p.residentsBan, p.escort, p.mandatoryRoute, p.schedule]) Object.assign(m, { base: 1, max: 1 });
      Object.assign(p.totalBan, { base: 0, perHostility: 0, heatWeight: 0, max: 0 });
    });
    const ctx = testContext(data, 5);
    const away = [...allMatches(ctx.world)]
      .filter((l) => l.kind === 'league' && l.match.away === ctx.world.followedClubId)
      .sort((a, b) => a.match.date.localeCompare(b.match.date))[0]!;
    ctx.setDate(away.match.date);
    expect(ensureTripPlan(ctx, away.match.id)).not.toBeNull();
    decidePrescriptions(ctx, away.match.id);
    const texts = new Texts();
    for (const m of ctx.world.inbox) texts.add('inbox', m.bodyKey, m.params);
    expect(texts.all()).toHaveLength(1);
    expect(broken(texts.all())).toEqual([]);
  });

  it('the chronicle of the followed club matches', () => {
    const engine = GameEngine.newGame(7, realData());
    const texts = new Texts();
    let matches = 0;
    for (let day = 0; day < 250 && matches < 10; day++) {
      answerPending(engine);
      const today = engine.world.agenda.find((a) => a.kind === 'match' && a.date === engine.world.date);
      if (today?.refId && engine.dispatch({ type: 'startLiveMatch', matchId: today.refId }).ok) {
        engine.dispatch({ type: 'finishLiveMatch' });
        for (const l of getMatchChronicle(engine.world, engine.data, today.refId)?.lines ?? [])
          texts.add('chronicle', l.key, l.params);
        matches += 1;
      }
      engine.advanceOneDay();
    }
    expect(matches).toBe(10);
    expect(broken(texts.all())).toEqual([]);
  });
});
