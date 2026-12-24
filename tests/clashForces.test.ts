/**
 * P5: away meetings must not be hopeless by default, and at home the group gets the
 * chance to ambush the visitors (an abstract decision, sez. 3).
 */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import type { World } from '@/core/world';
import { buildClashContext, openClash } from '@/sim/clashes/open';
import { fanbaseNumbers, groupSize, sidePowers } from '@/sim/clashes/power';
import { policeChance, winOdds } from '@/sim/clashes/resolve';
import type { ClashGround, ClashPlace } from '@/sim/clashes/types';
import { getDecision } from '@/sim/events/views';
import { findMatch } from '@/sim/football/state';
import { protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist } from '@/sim/members/people';
import { answerPending, realData, testContext, type TestContext } from './helpers';

const CLUB = 'bolognia';
const data = realData();

function setup(): { ctx: TestContext; groupId: string; opponents: string[] } {
  const ctx = testContext(data, 8, { followedClubId: CLUB });
  const league = ctx.world.clubs[CLUB]!.leagueId;
  const opponents = Object.values(ctx.world.clubs)
    .filter((c) => c.id !== CLUB && c.leagueId === league)
    .map((c) => c.id);
  return { ctx, groupId: protagonistGroupId(ctx.world)!, opponents };
}

const median = (list: number[]): number => [...list].sort((a, b) => a - b)[list.length >> 1]!;

/** Win odds of a plain fight against every league opponent, on several days. */
function awayFights(place: ClashPlace, ground: ClashGround) {
  const { ctx, groupId, opponents } = setup();
  const group = ctx.world.groups[groupId]!;
  const ownNumbers = Math.round(groupSize(group) * 0.4 * data.balance.clashes.places[place].turnout);
  const rows: { odds: number; them: number; cap: number }[] = [];
  for (const date of ['2026-09-13', '2026-10-04', '2026-11-22', '2027-02-14']) {
    ctx.setDate(date);
    for (const opponentClubId of opponents) {
      const c = buildClashContext(ctx, { place, ground, opponentClubId, ownNumbers, protagonistPresent: false }, groupId);
      const p = sidePowers(ctx.world, data, c, 'confront');
      const cap = Math.round(fanbaseNumbers(ctx.world, opponentClubId) * data.balance.clashes.places[place].opponentTurnout);
      rows.push({ odds: winOdds(data, p.own, p.opponent), them: c.opponentNumbers, cap });
    }
  }
  return rows;
}

describe('forces away from home (P5)', () => {
  it.each([
    ['serviceArea', 'neutral', 0.3],
    ['station', 'neutral', 0.3],
    ['prematch', 'away', 0.18],
    ['outflow', 'away', 0.18],
  ] as const)('a %s meeting is a fight that can go either way', (place, ground, floor) => {
    const rows = awayFights(place, ground);
    expect(median(rows.map((r) => r.odds))).toBeGreaterThan(floor);
    expect(Math.min(...rows.map((r) => r.odds))).toBeGreaterThan(0.1);
    for (const r of rows) expect(r.them).toBeLessThanOrEqual(r.cap);
  });

  it('the road gives good days and bad days', () => {
    const odds = awayFights('serviceArea', 'neutral').map((r) => r.odds);
    expect(Math.max(...odds)).toBeGreaterThan(0.55);
    expect(Math.min(...odds)).toBeLessThan(0.35);
  });

  it('at home the visitors still bring their travelling share', () => {
    const { ctx, groupId, opponents } = setup();
    const opponentClubId = opponents[0]!;
    const c = buildClashContext(ctx, { place: 'station', ground: 'home', opponentClubId, protagonistPresent: false }, groupId);
    const { places, opponent } = data.balance.clashes;
    expect(c.opponentNumbers).toBe(Math.round(fanbaseNumbers(ctx.world, opponentClubId) * places.station.opponentTurnout * opponent.awayShare));
  });
});

/** An ambush opportunity put in front of a protagonist who sits in the direttivo. */
function opportunity() {
  const { ctx, groupId, opponents } = setup();
  const me = getProtagonist(ctx.world);
  me.roles = ['vice-leader'];
  const group = ctx.world.groups[groupId]!;
  me.groupId = group.id;
  if (!group.memberIds.includes(me.id)) group.memberIds.push(me.id);
  const res = openClash(ctx, {
    place: 'station',
    ground: 'home',
    opponentClubId: opponents[0]!,
    groupId,
    canAmbush: true,
    opportunity: true,
    protagonistPresent: true,
  });
  expect(res).toMatchObject({ ok: true, pending: true });
  const messageId = ctx.world.clashes.pending[0]!.messageId;
  return { ctx, group, messageId };
}

describe('ambush opportunity at home (P5)', () => {
  it('offers the ambush, an open fight, reinforcements or letting them pass', () => {
    const { ctx, messageId } = opportunity();
    const choices = getDecision(ctx.world, data, messageId)!.choices;
    expect(choices.map((c) => c.id)).toEqual(['ambush', 'confront', 'reinforcements', 'letPass']);
    expect(choices[0]!.available).toBe(true);
  });

  // A group the police already watch closely, visitors under escort: the worst usual case.
  it.each([
    ['station', 0.4],
    ['outflow', 0.55],
  ] as const)('usually goes through without the police, at the %s', (place, ceiling) => {
    const { ctx, groupId, opponents } = setup();
    ctx.world.groups[groupId]!.stats.heat = 90;
    const c = buildClashContext(
      ctx,
      { place, ground: 'home', opponentClubId: opponents[0]!, canAmbush: true, opportunity: true, escort: true },
      groupId,
    );
    const ambush = policeChance(ctx.world, data, c, 'ambush');
    expect(ambush).toBeLessThan(ceiling);
    expect(ambush).toBeLessThan(policeChance(ctx.world, data, c, 'confront') - 0.3);
  });

  it('comes up over a season against hostile visitors, and only at home', () => {
    let seen = 0;
    for (const seed of [1, 2, 3]) {
      const engine = GameEngine.newGame(seed, data, {}, { followedClubId: CLUB });
      const world = engine.world as World;
      const me = getProtagonist(world);
      const ids = new Set<string>();
      for (let guard = 0; engine.world.date < '2027-07-01' && guard < 900; guard++) {
        me.career.seasonTicketSeason = world.season;
        answerPending(engine);
        engine.continue();
        for (const c of engine.world.clashes.history) {
          if (!c.context.opportunity || ids.has(c.id)) continue;
          ids.add(c.id);
          expect(findMatch(world, c.context.matchId!)?.match.home).toBe(CLUB);
        }
      }
      seen += ids.size;
    }
    // Three seasons: a few chances each, never a weekly routine.
    expect(seen).toBeGreaterThan(2);
    expect(seen).toBeLessThan(30);
  }, 120_000);
});
