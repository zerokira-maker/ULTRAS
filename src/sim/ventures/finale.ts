/**
 * The day the story ends with: at most balance ventures.finale.turns exchanges on a clock.
 *
 *   progress at the start = start.count * count / 100 + start.card * cards held (at most start.cardMax)
 *   threat at the start   = start.threat + start.alarm * alarm
 *   chance                = finale chance of the risk + attribute * (mean(courage, composure, leadership) - 10) / 10
 *                           - fear * threat / 100, within move.min..max
 *   push    progress += gain[kind] * (1 worked, `failed` not, `wrong` for a key of another truth)
 *   shield  threat -= shield[kind] * the same;  time: minutes += time[kind] * the same
 *   an open move can be made again, for `again` of its worth each time; the others only once
 *   a move that fails raises the threat by ko[risk], a wrong key by wrongThreat
 *   then one reply of the adversary, drawn: minutes, threat, or a card (nothing to burn: threat)
 *
 * Over: progress at `target` (won, before any reply), threat 100, turns or minutes spent.
 * triumph: won with the threat below `calm` and a key that worked. costly: won otherwise. saved: progress from `savedFrom`.
 */
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { FinaleMoveDef, VentureDef, VentureOutcome } from '@/data/schemas/ventures';
import { clamp, lot, round1 } from '@/sim/football/math';
import { getProtagonist } from '@/sim/members/people';
import type { VentureError } from './commands';
import { conclude } from './consequences';
import { heldCards, holds, ventureDef } from './rules';
import type { FinaleLine, FinaleRun, VentureRun } from './types';

export function openFinale(data: GameData, def: VentureDef, run: VentureRun): FinaleRun {
  const { start } = data.balance.ventures.finale;
  return {
    turn: 0,
    minutes: def.finale.minutes,
    progress: round1((start.count * run.count) / 100 + Math.min(start.cardMax, start.card * heldCards(run).length)),
    threat: round1(start.threat + start.alarm * run.alarm),
    used: [],
    log: [],
  };
}

export function finaleChance(world: World, data: GameData, f: FinaleRun, m: Pick<FinaleMoveDef, 'risk'>): number {
  const { finale: cfg, move } = data.balance.ventures;
  const { courage, composure, leadership } = getProtagonist(world).attributes;
  const skill = (courage + composure + leadership) / 3;
  return clamp(cfg.chance[m.risk] + (cfg.attribute * (skill - 10)) / 10 - (cfg.fear * f.threat) / 100, move.min, move.max);
}

/** Times it has been made. */
export const finaleUses = (f: FinaleRun, m: FinaleMoveDef): number => f.used.filter((id) => id === m.id).length;
/** Cards are played once; what needs none can be tried again. */
export const finaleSpent = (f: FinaleRun, m: FinaleMoveDef): boolean => m.kind !== 'open' && f.used.includes(m.id);

export function finaleBlock(run: VentureRun, f: FinaleRun, m: FinaleMoveDef): VentureError | null {
  if (finaleSpent(f, m)) return 'done';
  if (!m.needs.every((c) => holds(run, c))) return 'cards';
  return m.minutes > f.minutes ? 'minutes' : null;
}

export const finaleLeft = (def: VentureDef, run: VentureRun, f: FinaleRun): FinaleMoveDef[] =>
  def.finale.moves.filter((m) => finaleBlock(run, f, m) === null);

export function finaleOutcome(data: GameData, def: VentureDef, f: FinaleRun): VentureOutcome {
  const cfg = data.balance.ventures.finale;
  if (f.progress < cfg.target[def.id]) return f.progress >= cfg.savedFrom ? 'saved' : 'rout';
  const key = f.log.some((l) => l.how === 'ok' && def.finale.moves.find((m) => m.id === l.moveId)?.kind === 'key');
  return key && f.threat < cfg.calm ? 'triumph' : 'costly';
}

function reply(ctx: SimContext, def: VentureDef, run: VentureRun, f: FinaleRun, line: FinaleLine): void {
  const { seed } = ctx.world;
  const cfg = ctx.data.balance.ventures.finale.reply;
  // Never the same twice in a row.
  const list = def.finale.replies.filter((r) => r.id !== f.log.at(-2)?.reply);
  const pick = list[Math.floor(lot(seed, def.id, lotKey('ventures', 'reply'), f.turn) * list.length)]!;
  line.reply = pick.id;
  line.hit = pick.hits;
  if (pick.hits === 'time') f.minutes = Math.max(0, f.minutes - cfg.time);
  const played = new Set(def.finale.moves.filter((m) => m.kind === 'key' && f.used.includes(m.id)).flatMap((m) => m.needs));
  const cards = pick.hits === 'card' ? heldCards(run).filter((c) => !played.has(c)) : [];
  const lost = cards[Math.floor(lot(seed, def.id, lotKey('ventures', 'reply'), f.turn, 'card') * cards.length)];
  if (lost) {
    run.cards[lost]!.lost = true;
    line.lost = lost;
  } else if (pick.hits !== 'time') {
    line.hit = 'threat';
    f.threat = Math.min(100, f.threat + cfg.threat);
  }
}

export function playFinaleMove(ctx: SimContext, moveId: string): VentureError | null {
  const { world, data } = ctx;
  const run = world.ventures?.active;
  const def = run && ventureDef(data, run.id);
  if (!run || !def) return 'none';
  const f = run.finale;
  if (run.stage !== 'finale' || !f) return 'stage';
  const m = def.finale.moves.find((x) => x.id === moveId);
  if (!m) return 'unknown';
  const why = finaleBlock(run, f, m);
  if (why) return why;
  const cfg = data.balance.ventures.finale;
  const wrong = m.kind === 'key' && !m.truths?.includes(run.truth);
  const ok = !wrong && lot(world.seed, def.id, lotKey('ventures', 'finale'), m.id, f.turn) < finaleChance(world, data, f, m);
  const uses = finaleUses(f, m);
  const worth = (ok ? 1 : wrong ? cfg.wrong : cfg.failed) * cfg.again ** uses;
  f.used.push(m.id);
  f.turn += 1;
  f.minutes -= m.minutes;
  const plain = m.kind === 'open' ? 'open' : 'card';
  if (m.aim === 'push') f.progress = round1(Math.min(100, f.progress + cfg.gain[m.kind] * worth));
  else if (m.aim === 'shield') f.threat = round1(Math.max(0, f.threat - cfg.shield[plain] * worth));
  else f.minutes += Math.round(cfg.time[plain] * worth);
  if (!ok) f.threat = round1(Math.min(100, f.threat + (wrong ? cfg.wrongThreat : cfg.ko[m.risk])));
  const line: FinaleLine = { moveId: m.id, how: ok ? 'ok' : wrong ? 'wrong' : 'ko', reply: null, hit: null, lost: null, ...(uses > 0 && { again: true as const }) };
  f.log.push(line);
  const over = (): boolean => f.progress >= cfg.target[def.id] || f.threat >= 100 || f.turn >= cfg.turns || finaleLeft(def, run, f).length === 0;
  if (!over()) reply(ctx, def, run, f, line);
  if (over()) conclude(ctx, def, run, finaleOutcome(data, def, f), false);
  return null;
}

/** The day has gone by without him, or before the end: what he had gathered decides how much is lost. */
export function missedOutcome(data: GameData, def: VentureDef, run: VentureRun): VentureOutcome {
  const best = run.finale ? finaleOutcome(data, def, run.finale) : 'rout';
  return best === 'rout' && heldCards(run).length < data.balance.ventures.finale.savedCards ? 'rout' : 'saved';
}
