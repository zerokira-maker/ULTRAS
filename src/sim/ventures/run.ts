/**
 * A story under way, from the yes to the day of the finale. Numbers: balance/ventures.json.
 *
 *   acceptVenture / refuseVenture / dropVenture
 *   playMove         spends evenings, pays, draws: the cards of the result, or the alarm and the price of the mode
 *   chooseSacrifice  one of two, then the finale (finale.ts)
 *   stepRun(ctx)     every morning: the plan of the adversary, the twist, the week, the last day
 *   closeDay(ctx)    evening of the last day: who has not played it has lost
 * Every draw is a lot on the story, the move and the try: the same choices give the same story.
 */
import { addDays, diffDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { VentureDef } from '@/data/schemas/ventures';
import { movePurse } from '@/sim/economy/purse';
import { lot } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { getProtagonist } from '@/sim/members/people';
import { guestsOut } from '@/sim/politics/measures';
import type { VentureError } from './commands';
import { applyEffects, close, conclude } from './consequences';
import { missedOutcome, openFinale } from './finale';
import { burned, chanceOf, moveBlock, resultOf, storyDay, ventureDef, ventureParams, weekEvenings } from './rules';
import type { VentureLine, VentureRun } from './types';

/** Texts for a move that fails again: ventureUi.again.<mode>1... */
const AGAIN_TEXTS = 2;

export { playFinaleMove } from './finale';

const note = (ctx: SimContext, run: VentureRun, kind: VentureLine['kind'], key: string, good: boolean): void => {
  run.log.push({ on: ctx.world.date, kind, key, good });
};

/** Cards he did not have; what the adversary has burned does not come back. */
function give(ctx: SimContext, def: VentureDef, run: VentureRun, cards: readonly string[]): void {
  const gone = burned(def, run, 'cards');
  for (const c of cards) if (!run.cards[c] && !gone.has(c)) run.cards[c] = { on: ctx.world.date };
}

function lose(run: VentureRun, cards: readonly string[]): void {
  for (const c of cards) if (run.cards[c]) run.cards[c].lost = true;
}

function newWeek(ctx: SimContext, run: VentureRun): void {
  const total = weekEvenings(ctx.world, ctx.data, ctx.world.date, run.endsOn);
  run.weekOf = ctx.world.date;
  run.evenings = { total, left: total };
}

/** The people he has found so far go into the plan of the trip, while it can still change. */
function syncCrowd(ctx: SimContext, def: VentureDef, run: VentureRun): void {
  if (def.counter?.goal !== 'crowd' || !run.matchId) return;
  ctx.world.ventures!.crowd = { matchId: run.matchId, people: Math.round((run.count * run.goal) / 100) };
}

export function acceptVenture(ctx: SimContext): VentureError | null {
  const { world, data } = ctx;
  const run = world.ventures?.active;
  const def = run && ventureDef(data, run.id);
  if (!run || !def) return 'none';
  if (run.stage !== 'offer') return 'stage';
  run.stage = 'running';
  run.startedOn = world.date;
  if (!run.matchId) run.endsOn = addDays(world.date, def.days);
  run.met = def.people.filter((p) => p.known).map((p) => p.id);
  for (const l of def.legacy) {
    const past = world.ventures!.done.find((d) => d.id === l.venture);
    if (!past || !(l.outcomes as string[]).includes(past.outcome)) continue;
    if (l.card) give(ctx, def, run, [l.card]);
    if (l.alarm) run.alarm = Math.min(100, run.alarm + data.balance.ventures.legacyAlarm);
    note(ctx, run, 'legacy', `legacy.${l.id}`, !l.alarm);
  }
  newWeek(ctx, run);
  return null;
}

export function refuseVenture(ctx: SimContext): VentureError | null {
  const run = ctx.world.ventures?.active;
  if (!run) return 'none';
  if (run.stage !== 'offer') return 'stage';
  close(ctx, run, 'refused');
  applyEffects(ctx, ctx.data.balance.ventures.refuse);
  return null;
}

export function dropVenture(ctx: SimContext): VentureError | null {
  const state = ctx.world.ventures;
  const run = state?.active;
  if (!state || !run) return 'none';
  if (run.stage === 'offer') return 'stage';
  close(ctx, run, 'dropped');
  applyEffects(ctx, ctx.data.balance.ventures.drop);
  delete state.crowd;
  return null;
}

export function playMove(ctx: SimContext, moveId: string): VentureError | null {
  const { world, data } = ctx;
  const run = world.ventures?.active;
  const def = run && ventureDef(data, run.id);
  if (!run || !def) return 'none';
  if (run.stage !== 'running') return 'stage';
  const m = def.moves.find((x) => x.id === moveId);
  if (!m) return 'unknown';
  const { why } = moveBlock(world, def, run, m);
  if (why) return why;
  const cfg = data.balance.ventures.move;
  const tries = (run.moves[m.id]?.tries ?? 0) + 1;
  const ok = lot(world.seed, def.id, lotKey('ventures', 'move'), m.id, tries) < chanceOf(world, data, run, m);
  run.evenings.left -= m.evenings;
  if (m.money) movePurse(world, data, 'eventsOut', -m.money);
  run.moves[m.id] = { on: world.date, ok, tries };
  if (!ok) {
    run.alarm = Math.min(100, run.alarm + cfg.failAlarm[m.risk]);
    applyEffects(ctx, cfg.fail[m.mode]);
    note(ctx, run, 'move', `moves.${m.id}.ko`, false);
    if (tries > 1) run.log.at(-1)!.again = ((tries - 2) % AGAIN_TEXTS) + 1;
    return null;
  }
  const { index, result } = resultOf(m, run.truth);
  run.alarm = Math.min(100, run.alarm + cfg.done);
  give(ctx, def, run, result?.gives ?? []);
  for (const p of result?.meets ?? []) if (!run.met.includes(p)) run.met.push(p);
  if (result?.count) {
    run.count = Math.min(100, run.count + result.count);
    syncCrowd(ctx, def, run);
  }
  note(ctx, run, 'move', `moves.${m.id}.ok${index + 1}`, true);
  return null;
}

export function chooseSacrifice(ctx: SimContext, optionId: string): VentureError | null {
  const { world, data } = ctx;
  const run = world.ventures?.active;
  const def = run && ventureDef(data, run.id);
  if (!run || !def) return 'none';
  if (run.stage !== 'sacrifice') return 'stage';
  const option = def.sacrifice.find((s) => s.id === optionId);
  if (!option) return 'unknown';
  lose(run, option.loses);
  give(ctx, def, run, option.gives);
  run.sacrifice = option.id;
  goesToMatch(ctx, run);
  note(ctx, run, 'sacrifice', `sacrifice.${option.id}.text`, true);
  run.stage = 'finale';
  run.finale = openFinale(data, def, run);
  return null;
}

/** The match it ends with: moved, or no longer for us. true: the story is over. */
function matchLost(ctx: SimContext, run: VentureRun): boolean {
  if (!run.matchId) return false;
  const match = findMatch(ctx.world, run.matchId)?.match;
  if (!match || (match.away === ctx.world.followedClubId && guestsOut(ctx.world, ctx.data, match))) return true;
  run.endsOn = match.date;
  return match.date < ctx.world.date;
}

/** The finale takes place on the way to the match: who plays it is going there. */
function goesToMatch(ctx: SimContext, run: VentureRun): void {
  if (run.matchId) getProtagonist(ctx.world).career.matchPlan[run.matchId] = true;
}

export function stepRun(ctx: SimContext, run: VentureRun): void {
  const { world, data } = ctx;
  const def = ventureDef(data, run.id);
  if (!def) {
    // A story the data no longer have: it goes without a trace.
    world.ventures!.active = null;
    return;
  }
  if (run.stage === 'offer') {
    if (world.date > run.offerUntil) refuseVenture(ctx);
    return;
  }
  if (matchLost(ctx, run)) {
    conclude(ctx, def, run, 'costly', true);
    return;
  }
  if (run.stage !== 'running') return;
  syncCrowd(ctx, def, run);
  const day = storyDay(def, run, world.date);
  const { hurry } = data.balance.ventures;
  const early = run.alarm >= hurry.alarm ? hurry.days : 0;
  for (const s of [...def.plan].sort((a, b) => a.day - b.day)) {
    if (run.plan.includes(s.id) || day < s.day - early) continue;
    run.plan.push(s.id);
    lose(run, s.burns.cards);
    note(ctx, run, 'plan', `plan.${s.id}`, false);
  }
  if (!run.twisted && day >= def.twist.day) {
    run.twisted = true;
    give(ctx, def, run, def.twist.gives);
    note(ctx, run, 'twist', `twist.${run.truth}`, true);
    pushMessage(ctx, { id: `ventures-${def.id}-twist`, kind: 'info', titleKey: `venture.${def.id}.title`, bodyKey: `venture.${def.id}.twist.${run.truth}`, params: ventureParams(world, data, run), important: true });
  }
  if (world.date >= run.endsOn) {
    run.stage = 'sacrifice';
    goesToMatch(ctx, run);
    run.evenings = { total: 0, left: 0 };
    ctx.interrupt('deadline');
  } else if (run.weekOf && diffDays(run.weekOf, world.date) >= 7) {
    newWeek(ctx, run);
    run.alarm = Math.max(0, run.alarm - data.balance.ventures.move.cool);
    if (def.moves.some((m) => moveBlock(world, def, run, m).why === null)) ctx.interrupt('deadline');
  }
}

export function closeDay(ctx: SimContext, run: VentureRun): void {
  const def = ventureDef(ctx.data, run.id);
  if (def && (run.stage === 'sacrifice' || run.stage === 'finale') && ctx.world.date >= run.endsOn)
    conclude(ctx, def, run, missedOutcome(ctx.data, def, run), true);
}

