/**
 * Truces between our fanbase and a hostile one: one at a time, until a day. Numbers and rules: movement.json `truce`
 * (src/data/schemas/movementBalance.ts). State: world.truces. Every draw is a lot().
 *
 *   activeTruce(world) / truceWith(world, clubId)   who we have one with today
 *   truceStops(ctx, clubId, place)   asked by openClash, the only way into a clash: true = nobody touches anybody. Now and
 *                                    then somebody does all the same: the truce is over and the clash goes on
 *   offerTruce(ctx, clubId)          we ask, they answer some days later (effect truce offer; also for other systems)
 *   answerTruce(ctx, yes)            our answer to theirs (effects truce accept, refuse)
 *   breakTruce(ctx)                  we break it (effect truce break)
 *   stepTruces(ctx)                  day start (movement system): requests, answers, temptation, the last day
 *   truceParams(world, data)         {truceClub} and {truceUntil}: of the one in force, of the one asked, of the last
 *
 * The events tell what follows from the protagonist's own answers; the messages (truceMsg) their answers, what an NPC leader
 * decides, and how it ends when he has nothing to do with it.
 */
import { addDays, diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { fireChainedEvent, withdrawDecision } from '@/sim/events/engine';
import { clubDef, hasClub } from '@/sim/football/defs';
import { clamp, lot } from '@/sim/football/math';
import { changeHonour, honourPull, leadingGroup } from '@/sim/group/honour';
import { activeGroup, groupLeaderId, protagonistGroupId, protagonistLeads } from '@/sim/group/queries';
import { pushNews } from '@/sim/media/news';
import { changeRivalry, getRivalry } from './relations';
import { actingGroup, isEnemy, isFriend } from './ties';
import type { Truce, TruceAsk, TrucesState } from './types';

const MSG = 'truceMsg';
const NEWS = ['news', 'truce'].join('.');
/** Chain events of the contents that ask the leader. */
export const TRUCE_ASKS = { asked: 'mv-truce-asked', tempted: 'mv-truce-tempted' } as const;

const state = (world: World): TrucesState => (world.truces ??= { active: null, ask: null, last: null, askedIn: null });

/* ---------------------------------------------------------------- reads */

export const activeTruce = (world: Pick<World, 'truces'>): Truce | null => world.truces?.active ?? null;

export const truceWith = (world: Pick<World, 'truces'>, clubId: string | null): boolean => clubId !== null && activeTruce(world)?.clubId === clubId;

export function truceParams(world: World, data: GameData): TextParams {
  const s = world.truces;
  const t = s?.active ?? s?.ask ?? s?.last;
  return t ? { truceClub: clubDef(data, t.clubId).name, truceUntil: t.until } : {};
}

const tieWith = (world: World, data: GameData, clubId: string) => getRivalry(world, data, world.followedClubId, clubId).type;

/** Nothing in the way of one with them: none in force or asked, and we are not about to face them for a friend. */
const free = (world: World, data: GameData, clubId: string): boolean =>
  hasClub(data, clubId) && !world.truces?.active && !world.truces?.ask && world.diplomacy?.call?.opponent !== clubId;

/** Could they ask us for one: only who is hostile. */
const possible = (world: World, data: GameData, clubId: string): boolean => free(world, data, clubId) && isEnemy(tieWith(world, data, clubId));

/** They are in the national campaign we carry. */
const together = (world: World, clubId: string): boolean => {
  const m = world.movement?.campaign;
  return m?.stage === 'on' && m.joined.includes(clubId);
};

/** That they say yes to us. */
export function truceOdds(world: World, data: GameData, clubId: string): number {
  const cfg = data.balance.movement.truce.answer;
  return clamp(
    cfg.base +
      cfg.honour * honourPull(data, actingGroup(world)) +
      cfg.relation * (getRivalry(world, data, world.followedClubId, clubId).value / 100) +
      (world.movement?.campaign?.stage === 'on' ? cfg.campaign : 0) +
      (together(world, clubId) ? cfg.joined : 0),
    cfg.min,
    cfg.max,
  );
}

/* -------------------------------------------------------------- telling */

const paramsOf = (ctx: SimContext, t: Pick<Truce, 'clubId' | 'groupId' | 'until'>): TextParams => ({
  truceClub: clubDef(ctx.data, t.clubId).name,
  truceUntil: t.until,
  group: ctx.world.groups[t.groupId]?.name ?? '',
});

function say(ctx: SimContext, t: Pick<Truce, 'clubId' | 'groupId' | 'until'>, name: 'yes' | 'no' | 'ours' | 'over' | 'brokenUs' | 'brokenThem'): void {
  // The group that made it may be gone: who answers for it now is told.
  const group = activeGroup(ctx.world, t.groupId) ?? actingGroup(ctx.world);
  if (!group || protagonistGroupId(ctx.world) !== group.id) return;
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(ctx, `${MSG}.${name}.title`),
    bodyKey: resolveText(ctx, `${MSG}.${name}.body`),
    params: paramsOf(ctx, t),
    important: true,
  });
}

const news = (ctx: SimContext, t: Truce, name: 'made' | 'broken'): void =>
  void pushNews(ctx, { key: `${NEWS}.${name}`, params: { ...paramsOf(ctx, t), club: clubDef(ctx.data, ctx.world.followedClubId).name }, scope: 'national', clubIds: [t.clubId] });

/* ----------------------------------------------------- beginning and end */

const between = (world: World, key: 'truceDays' | 'truceAnswerDay', { min, max }: { min: number; max: number }, clubId: string): string =>
  addDays(world.date, min + Math.floor(lot(world.seed, world.date, lotKey('rivals', key), clubId) * (max - min + 1)));

function make(ctx: SimContext, a: TruceAsk): void {
  const { world, data } = ctx;
  const s = state(world);
  s.ask = null;
  s.active = { clubId: a.clubId, groupId: a.groupId, since: world.date, until: a.until, tempted: false };
  changeRivalry(world, data, world.followedClubId, a.clubId, 'truce', data.balance.movement.truce.rivalry.made);
  news(ctx, s.active, 'made');
}

function end(ctx: SimContext, t: Truce, brokenBy: 'us' | 'them' | null, ownScale = 1): void {
  const { world, data } = ctx;
  const { rivalry } = data.balance.movement.truce;
  const s = state(world);
  s.active = null;
  s.last = { clubId: t.clubId, until: t.until, endedOn: world.date, brokenBy };
  withdrawDecision(world, TRUCE_ASKS.tempted);
  const ours = activeGroup(world, t.groupId) ?? actingGroup(world);
  const theirs = leadingGroup(world, t.clubId);
  if (brokenBy === null) {
    for (const [group, clubId] of [[ours, t.clubId], [theirs, world.followedClubId]] as const) if (group) changeHonour(world, data, group, 'truceKept', { clubId });
    changeRivalry(world, data, world.followedClubId, t.clubId, 'truce', rivalry.kept);
    return;
  }
  if (brokenBy === 'us' && ours) changeHonour(world, data, ours, 'truceBroken', { clubId: t.clubId, scale: ownScale });
  if (brokenBy === 'them' && theirs) changeHonour(world, data, theirs, 'truceBroken', { clubId: world.followedClubId });
  changeRivalry(world, data, world.followedClubId, t.clubId, 'snub', rivalry.broken);
  news(ctx, t, 'broken');
}

/** Somebody did it on his own: nobody had decided it. */
function slip(ctx: SimContext, t: Truce, u: number): void {
  const { theirs, ourScale } = ctx.data.balance.movement.truce.slip;
  const by = u < theirs ? 'them' : 'us';
  end(ctx, t, by, ourScale);
  say(ctx, t, by === 'them' ? 'brokenThem' : 'brokenUs');
}

export function truceStops(ctx: SimContext, clubId: string, place: string): boolean {
  const { world, data } = ctx;
  const t = activeTruce(world);
  if (t?.clubId !== clubId) return false;
  if (lot(world.seed, world.date, lotKey('rivals', 'truceSlip'), clubId, place) >= data.balance.movement.truce.slip.chance) return true;
  slip(ctx, t, lot(world.seed, world.date, lotKey('rivals', 'truceSlipWho'), clubId, place));
  return false;
}

/* --------------------------------------------------------------- entries */

/**
 * Whoever asks gets an answer, even when nothing can come of it. With one already in force nothing happens. Only friends have
 * nothing to stop: what goes with the request (a van for their town) may have just made rivals a little less hostile.
 */
export function offerTruce(ctx: SimContext, clubId: string | null): void {
  const { world, data } = ctx;
  const group = actingGroup(world);
  if (!clubId || !group || truceWith(world, clubId) || !hasClub(data, clubId)) return;
  const until = between(world, 'truceDays', data.balance.movement.truce.days, clubId);
  if (!free(world, data, clubId) || isFriend(tieWith(world, data, clubId))) return say(ctx, { clubId, groupId: group.id, until }, 'no');
  state(world).ask = {
    by: 'us',
    clubId,
    groupId: group.id,
    askedOn: world.date,
    dueOn: between(world, 'truceAnswerDay', data.balance.movement.truce.answerDays, clubId),
    until,
  };
}

export function answerTruce(ctx: SimContext, yes: boolean): void {
  const { world, data } = ctx;
  const a = world.truces?.ask;
  if (a?.by !== 'them') return;
  if (yes) return make(ctx, a);
  state(world).ask = null;
  changeRivalry(world, data, world.followedClubId, a.clubId, 'snub', data.balance.movement.truce.rivalry.refused);
}

export function breakTruce(ctx: SimContext): void {
  const t = activeTruce(ctx.world);
  if (t) end(ctx, t, 'us');
}

/* ------------------------------------------------------------------ time */

/** False: there is nobody to answer. */
function ask(ctx: SimContext, what: keyof typeof TRUCE_ASKS, t: Pick<Truce, 'clubId' | 'groupId' | 'until'>): boolean {
  const id = TRUCE_ASKS[what];
  const scope = { actors: {}, params: { ...paramsOf(ctx, t), opponent: clubDef(ctx.data, t.clubId).name }, clubs: { opponent: t.clubId } };
  return fireChainedEvent(ctx, id, scope, 0) && ctx.world.events.pending.some((d) => d.eventId === id);
}

/** One of those who joined the campaign and do not stand us, once a campaign. */
function theyAsk(ctx: SimContext): void {
  const { world, data } = ctx;
  const m = world.movement?.campaign;
  if (m?.stage !== 'on' || world.truces?.askedIn === m.since) return;
  const days = diffDays(m.since, world.date);
  if (days <= 0 || days % 7 !== 0) return;
  const from = m.joined.filter((id) => possible(world, data, id)).sort();
  if (from.length === 0 || lot(world.seed, world.date, lotKey('rivals', 'truceAsk')) >= data.balance.movement.truce.ask) return;
  const clubId = from[Math.floor(lot(world.seed, world.date, lotKey('rivals', 'truceWho')) * from.length)]!;
  const s = state(world);
  s.askedIn = m.since;
  const a: TruceAsk = { by: 'them', clubId, groupId: m.groupId, askedOn: world.date, dueOn: world.date, until: between(world, 'truceDays', data.balance.movement.truce.days, clubId) };
  s.ask = a;
  if (protagonistLeads(world, data, m.groupId) && ask(ctx, 'asked', a)) return;
  leaderAnswers(ctx, a);
}

function leaderAnswers(ctx: SimContext, a: TruceAsk): void {
  const { world, data } = ctx;
  const cfg = data.balance.movement.truce.npc;
  const group = world.groups[a.groupId];
  const aggression = world.members[(group && groupLeaderId(group)) ?? '']?.attributes.aggression ?? 10;
  const luck = 2 * lot(world.seed, world.date, lotKey('rivals', 'truceLeader'), a.clubId) - 1;
  const yes = cfg.base + cfg.honour * honourPull(data, group) - (cfg.aggression * (aggression - 10)) / 10 + cfg.noise * luck >= 0;
  answerTruce(ctx, yes);
  if (yes) say(ctx, a, 'ours');
}

function theyAnswer(ctx: SimContext, a: TruceAsk): void {
  const { world, data } = ctx;
  if (!isFriend(tieWith(world, data, a.clubId)) && lot(world.seed, a.askedOn, lotKey('rivals', 'truceAnswer'), a.clubId) < truceOdds(world, data, a.clubId)) {
    make(ctx, a);
    say(ctx, a, 'yes');
    return;
  }
  state(world).ask = null;
  say(ctx, a, 'no');
}

/** A day of the truce, drawn once, as a part of its length. */
function dayOf(world: World, t: Truce, key: 'truceWhimDay' | 'truceTempt', from: number, to: number): string {
  const part = from + (to - from) * lot(world.seed, t.since, lotKey('rivals', key), t.clubId);
  return addDays(t.since, Math.max(1, Math.round(part * diffDays(t.since, t.until))));
}

export function stepTruces(ctx: SimContext): void {
  const { world, data } = ctx;
  const s = world.truces;
  const t = s?.active;
  const a = s?.ask;
  if (t) {
    const { slip: cfg, tempt } = data.balance.movement.truce;
    if (world.date > t.until) {
      end(ctx, t, null);
      say(ctx, t, 'over');
    } else if (lot(world.seed, t.since, lotKey('rivals', 'truceWhim'), t.clubId) < cfg.whim && dayOf(world, t, 'truceWhimDay', 0.2, 0.9) === world.date) {
      slip(ctx, t, lot(world.seed, world.date, lotKey('rivals', 'truceSlipWho'), t.clubId));
    } else if (!t.tempted && world.date >= dayOf(world, t, 'truceTempt', tempt.min, tempt.max) && protagonistLeads(world, data, t.groupId)) {
      t.tempted = true;
      ask(ctx, 'tempted', t);
    }
  } else if (a?.by === 'us') {
    if (world.date >= a.dueOn) theyAnswer(ctx, a);
  } else if (a) {
    // Nobody is asking the protagonist any more, and he has not answered.
    if (!world.events.pending.some((d) => d.eventId === TRUCE_ASKS.asked)) leaderAnswers(ctx, a);
  } else theyAsk(ctx);
}
