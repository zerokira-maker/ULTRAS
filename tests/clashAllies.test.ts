/**
 * P10: who comes to help in a clash. Friends come only when it makes sense (near enough,
 * not friends of the opponent), in numbers comparable to ours, and the game names them.
 */
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n } from '@/i18n';
import { resolveClashDecision } from '@/sim/clashes/decision';
import { buildClashContext, openClash } from '@/sim/clashes/open';
import { reinforcementsFor, sidePowers } from '@/sim/clashes/power';
import { winOdds } from '@/sim/clashes/resolve';
import type { ClashContext, ClashGround } from '@/sim/clashes/types';
import { clubDistanceKm } from '@/sim/career/attendance';
import { clubDef } from '@/sim/football/defs';
import { getClub } from '@/sim/football/queries';
import { protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { setRivalry } from '@/sim/rivals/relations';
import { realData, testContext, type TestContext } from './helpers';

const data = realData();
const US = 'bolognia';
const rules = data.balance.clashes.choices.allies;

const km = (a: string, b: string): number => clubDistanceKm(data, a, b);

/** A world where nobody has any stored relation with anybody. */
function world(): { ctx: TestContext; groupId: string; clubs: string[] } {
  const ctx = testContext(data, 8, { followedClubId: US });
  ctx.world.rivalries = {};
  return { ctx, groupId: protagonistGroupId(ctx.world)!, clubs: Object.keys(ctx.world.clubs) };
}

/** The first club (by id) whose distance from `from` is in [min, max]. */
function clubAt(clubs: string[], from: string, min: number, max: number, except: string[] = []): string {
  const found = [...clubs].sort().find((id) => id !== from && !except.includes(id) && km(from, id) >= min && km(from, id) <= max);
  if (!found) throw new Error(`no club between ${min} and ${max} km from ${from}`);
  return found;
}

function meeting(ctx: TestContext, groupId: string, opponentClubId: string, ground: ClashGround): ClashContext {
  return buildClashContext(
    ctx,
    { place: 'station', ground, opponentClubId, ownNumbers: 25, protagonistPresent: false },
    groupId,
  );
}

const helpers = (ctx: TestContext, c: ClashContext): string[] => reinforcementsFor(ctx.world, data, c).allies.map((a) => a.clubId);

describe('who comes to help (P10)', () => {
  it('a twinned fanbase close by comes, in numbers comparable to ours', () => {
    const { ctx, groupId, clubs } = world();
    const friend = clubAt(clubs, US, 30, rules.maxKm);
    const foe = clubAt(clubs, US, 30, 600, [friend]);
    setRivalry(ctx.world, data, US, friend, 85);
    const c = meeting(ctx, groupId, foe, 'home');
    expect(helpers(ctx, c)).toEqual([friend]);
    const { numbers } = reinforcementsFor(ctx.world, data, c);
    expect(numbers).toBeGreaterThanOrEqual(Math.round(c.ownNumbers * rules.share.min));
    expect(numbers).toBeLessThanOrEqual(Math.round(c.ownNumbers * rules.share.max));
  });

  it('all the friends together never outnumber the cap', () => {
    const { ctx, groupId, clubs } = world();
    const near = clubs.filter((id) => id !== US && km(US, id) <= rules.maxKm).sort().slice(0, 5);
    const foe = clubAt(clubs, US, 30, 600, near);
    for (const id of near) setRivalry(ctx.world, data, US, id, 85);
    const c = meeting(ctx, groupId, foe, 'home');
    expect(reinforcementsFor(ctx.world, data, c).numbers).toBeLessThanOrEqual(Math.round(c.ownNumbers * rules.share.max));
  });

  it('a twinned fanbase that is also friends with them stays out', () => {
    const { ctx, groupId, clubs } = world();
    const friend = clubAt(clubs, US, 30, rules.maxKm);
    const foe = clubAt(clubs, US, 30, 600, [friend]);
    setRivalry(ctx.world, data, US, friend, 85);
    setRivalry(ctx.world, data, friend, foe, 45);
    expect(helpers(ctx, meeting(ctx, groupId, foe, 'home'))).toEqual([]);
  });

  it('a friendly fanbase comes only against an enemy of its own', () => {
    const { ctx, groupId, clubs } = world();
    const friend = clubAt(clubs, US, 30, rules.maxKm);
    const foe = clubAt(clubs, US, 30, 600, [friend]);
    setRivalry(ctx.world, data, US, friend, 45);
    setRivalry(ctx.world, data, friend, foe, 0);
    expect(helpers(ctx, meeting(ctx, groupId, foe, 'home'))).toEqual([]);
    setRivalry(ctx.world, data, friend, foe, -50);
    expect(helpers(ctx, meeting(ctx, groupId, foe, 'home'))).toEqual([friend]);
  });

  it('distance counts, less so against their own enemy', () => {
    const { ctx, groupId, clubs } = world();
    const far = clubAt(clubs, US, rules.maxKm + 20, rules.enemyKm - 20);
    const farther = clubAt(clubs, US, rules.enemyKm + 20, 2000);
    const foe = clubAt(clubs, US, 30, 600, [far, farther]);
    for (const id of [far, farther]) {
      setRivalry(ctx.world, data, US, id, 85);
      setRivalry(ctx.world, data, id, foe, 0);
    }
    expect(helpers(ctx, meeting(ctx, groupId, foe, 'home'))).toEqual([]);
    for (const id of [far, farther]) setRivalry(ctx.world, data, id, foe, -85);
    expect(helpers(ctx, meeting(ctx, groupId, foe, 'home'))).toEqual([far]);
  });

  it('away, what counts is the distance from their city', () => {
    const { ctx, groupId, clubs } = world();
    const foe = clubAt(clubs, US, 500, 2000);
    const local = clubAt(clubs, foe, 0, rules.maxKm);
    setRivalry(ctx.world, data, US, local, 85);
    setRivalry(ctx.world, data, local, foe, 0);
    expect(helpers(ctx, meeting(ctx, groupId, foe, 'away'))).toEqual([local]);
    expect(helpers(ctx, meeting(ctx, groupId, foe, 'home'))).toEqual([]);
  });

  it('help improves the odds without deciding the fight', () => {
    const { ctx, groupId, clubs } = world();
    const friend = clubAt(clubs, US, 30, rules.maxKm);
    setRivalry(ctx.world, data, US, friend, 85);
    const c = meeting(ctx, groupId, clubAt(clubs, US, 30, 600, [friend]), 'home');
    const alone = sidePowers(ctx.world, data, c, 'confront');
    const helped = sidePowers(ctx.world, data, c, 'reinforcements');
    const before = winOdds(data, alone.own, alone.opponent);
    const after = winOdds(data, helped.own, helped.opponent);
    expect(after).toBeGreaterThan(before);
    expect(after - before).toBeLessThan(0.45);
  });
});

describe('the game names who helps (P10)', () => {
  beforeAll(async () => {
    await initI18n('it');
  });

  const render = (key: string, params: Record<string, string | number> | undefined, lng: string): string =>
    i18next.t(key, { ...params, lng });

  it('in the decision and in the result', () => {
    const { ctx, groupId, clubs } = world();
    const friend = clubAt(clubs, US, 30, rules.maxKm);
    const foe = clubAt(clubs, US, 30, 600, [friend]);
    setRivalry(ctx.world, data, US, friend, 85);
    const me = getProtagonist(ctx.world);
    me.roles = ['vice-leader'];
    me.groupId = groupId;
    const group = ctx.world.groups[groupId]!;
    if (!group.memberIds.includes(me.id)) group.memberIds.push(me.id);
    const res = openClash(ctx, {
      place: 'station',
      ground: 'home',
      opponentClubId: foe,
      groupId,
      canAmbush: true,
      protagonistPresent: true,
    });
    expect(res).toMatchObject({ ok: true, pending: true });
    const ask = ctx.world.inbox.find((m) => m.id === ctx.world.clashes.pending[0]!.messageId)!;
    const name = clubDef(data, friend).name;
    for (const lng of ['it', 'en']) {
      const body = render(ask.bodyKey, ask.params, lng);
      expect(body).toContain(name);
      expect(body).not.toMatch(/[{}]|\$t/);
    }

    expect(resolveClashDecision(ctx, ask, 'reinforcements', false)).toEqual({ ok: true });
    const told = ctx.world.inbox.find((m) => m.titleKey.startsWith('inbox.clash.result.'))!;
    for (const lng of ['it', 'en']) {
      const body = render(told.bodyKey, told.params, lng);
      expect(body).toContain(name);
      expect(body).not.toMatch(/[{}]|\$t/);
    }
  });

  it('says nothing about help when nobody comes', () => {
    const { ctx, groupId, clubs } = world();
    openClash(ctx, { place: 'station', ground: 'home', opponentClubId: clubAt(clubs, US, 30, 600), groupId, protagonistPresent: false });
    const told = ctx.world.inbox.find((m) => m.titleKey.startsWith('inbox.clash.result.'))!;
    expect(told.params?.help).toBe('');
    expect(render(told.bodyKey, told.params, 'it')).not.toMatch(/[{}]|\$t/);
  });
});

describe('the club page shows the fanbase relations (P10)', () => {
  it('lists friends first, enemies last, and nobody neutral', () => {
    const { ctx, clubs } = world();
    const [a, b, c] = clubs.filter((id) => id !== US && km(US, id) > 500).sort();
    setRivalry(ctx.world, data, US, a!, -85);
    setRivalry(ctx.world, data, US, b!, 85);
    setRivalry(ctx.world, data, US, c!, 45);
    const rows = getClub(ctx.world, data, US).relations.filter((r) => [a, b, c].includes(r.club.id));
    expect(rows.map((r) => [r.club.id, r.type])).toEqual([
      [b, 'twinned'],
      [c, 'friendly'],
      [a, 'hatred'],
    ]);
    expect(getClub(ctx.world, data, US).relations.map((r) => r.type)).not.toContain('neutral');
  });
});
