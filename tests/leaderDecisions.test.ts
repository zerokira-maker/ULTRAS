/** What only the leader of the group can answer is taken back as soon as he no longer leads it (EventDef.leaderOnly). */
import { describe, expect, it } from 'vitest';
import { executeCommand } from '@/core/commands';
import { ROLE } from '@/data/schemas/content';
import { grantProtagonistRole } from '@/sim/career/promotion';
import { removeRole } from '@/sim/career/roles';
import { revokeRole } from '@/sim/career/appointments';
import { followedGroups } from '@/sim/curva/queries';
import { eventDef, fireEvent, resolveDecision } from '@/sim/events/engine';
import { eventsSystem } from '@/sim/events/system';
import { groupLeaderId } from '@/sim/group/queries';
import { settleClosure } from '@/sim/club/closure';
import { clubAffairs } from '@/sim/club/state';
import { nextMatch } from '@/sim/events/context';
import { getProtagonist } from '@/sim/members/people';
import { continueUntil, realData, testContext, type TestContext } from './helpers';
import { GameEngine } from '@/core/engine';

const data = realData();
const LEADER_ONLY = [
  'acc-found',
  'bg-biggest-cloth',
  'bg-queue-for-money',
  'bg-same-hour',
  'bg-wrong-name',
  'club-closure-leader',
  'curva-common-vote-support',
  'curva-common-vote-trip',
  'curva-merge-ask',
  'df-curva-rumours',
  'df-exit-door',
  'df-favour-curva',
  'df-favour-people',
  'df-favour-silence',
  'df-lean-months',
  'df-newcomer-errands',
  'df-offer-lenders',
  'df-offer-merch',
  'df-offer-services',
  'df-offer-tickets',
  'df-old-guard-table',
  'df-police-questions',
  'df-tickets-wrong-hands',
  'equip-shopping-list',
  'gov-card',
  'gov-statement',
  'hn-arbiter',
  'hn-house-rules',
  'hq-bigger-offer',
  'hq-cheaper-offer',
  'ld-classroom',
  'ld-favourites',
  'ld-front-page',
  'ld-late-call',
  'ld-old-card',
  'ld-park',
  'ld-slow-answers',
  'ld-two-heads',
  'ld-two-pages',
  'ld-ward',
  'ld-week-off',
  'ld-without-you',
  'merch-club-brand',
  'merch-first-line',
  'merch-leftovers',
  'mv-ask-truce',
  'mv-club-call',
  'mv-start-leader',
  'mv-tired',
  'mv-truce-asked',
  'mv-truce-tempted',
  'mv-who-else',
  'ou-common-lawyer',
  'ou-prefect-table',
  'ou-school-fight',
  'pa-motion-winner',
  'pa-your-pick',
  'sl-blood',
  'sl-builder',
  'sl-flood',
  'sl-rival-parcel',
  'sl-rival-village',
  'sl-thank-letter',
  'sl-van-camera',
  'st-film-ask',
  'st-film-scene',
  'st-film-show',
  'st-heir-alone',
  'st-heir-ask',
  'st-heir-seat',
  'st-heir-slip',
  'tie-leader-break',
  'tie-leader-twin',
  'yr-party-for-you',
  'yr-same-speech',
  'yr-vice-waiting',
];

/** The protagonist leads a group and has this question on the table. */
function asked(eventId: string): TestContext {
  const ctx = testContext(data, 7, { followedClubId: 'bolognia' });
  const { world } = ctx;
  grantProtagonistRole(ctx, ROLE.cardHolder);
  const group = world.groups[getProtagonist(world).groupId!]!;
  for (const id of [...(group.roles[ROLE.groupLeader] ?? [])]) removeRole(world, data, id, ROLE.groupLeader);
  grantProtagonistRole(ctx, ROLE.groupLeader);
  expect(groupLeaderId(group)).toBe(world.protagonistId);
  const other = followedGroups(world).find((g) => g !== group)!;
  fireEvent(ctx, eventDef(data, eventId)!, { actors: {}, params: {}, groups: { other: other.id } });
  expect(world.events.pending.map((d) => d.eventId)).toEqual([eventId]);
  return ctx;
}

const waiting = ({ world }: TestContext): string[] => world.events.pending.map((d) => d.eventId);

describe('decisions of the leader', () => {
  it('are these ones', () => {
    expect(data.events.filter((e) => e.leaderOnly).map((e) => e.id).sort()).toEqual(LEADER_ONLY);
  });

  it.each(LEADER_ONLY)('%s: gone when he resigns, with its message closed', (eventId) => {
    const ctx = asked(eventId);
    const { messageId } = ctx.world.events.pending[0]!;
    expect(executeCommand(ctx, { type: 'resignRole', roleId: ROLE.groupLeader })).toEqual({ ok: true });
    expect(waiting(ctx)).toEqual([]);
    expect(ctx.world.inbox.find((m) => m.id === messageId)).toMatchObject({ resolved: true, read: true });
  });

  it('gone the next morning when the assembly has chosen somebody else', () => {
    const ctx = asked('tie-leader-twin');
    revokeRole(ctx, ctx.world.protagonistId, ROLE.groupLeader);
    eventsSystem.onDayStart!(ctx);
    expect(waiting(ctx)).not.toContain('tie-leader-twin');
  });

  it('stays while he leads, whatever else he answers', () => {
    const ctx = asked('tie-leader-twin');
    const def = eventDef(data, 'heavy-rain')!;
    fireEvent(ctx, def, { actors: {}, params: {} });
    resolveDecision(ctx, ctx.world.events.pending[1]!.messageId, def.choices[0]!.id);
    eventsSystem.onDayStart!(ctx);
    expect(waiting(ctx)).toContain('tie-leader-twin');
  });

  it('closed sector: once he has resigned, the new leader decides', () => {
    const engine = GameEngine.newGame(7, data, {}, { followedClubId: 'bolognia' });
    continueUntil(engine, '2026-09-20');
    const ctx = testContext(data, 7, { followedClubId: 'bolognia' });
    Object.assign(ctx.world, structuredClone(engine.world));
    const { world } = ctx;
    world.events.pending = [];
    grantProtagonistRole(ctx, ROLE.cardHolder);
    grantProtagonistRole(ctx, ROLE.groupLeader);
    const match = nextMatch(world, data, 0, true)!;
    clubAffairs(world, data).closure = { sanctionId: 's', matchId: match.matchId, left: 1, choice: null, attends: null };
    ctx.setDate(match.date.slice(0, 8) + String(Number(match.date.slice(8)) - 1).padStart(2, '0'));
    settleClosure(ctx);
    expect(waiting(ctx)).toEqual(['club-closure-leader']);
    executeCommand(ctx, { type: 'resignRole', roleId: ROLE.groupLeader });
    settleClosure(ctx);
    expect(waiting(ctx)).not.toContain('club-closure-leader');
    expect(clubAffairs(world, data).closure!.choice).not.toBeNull();
  });
});
