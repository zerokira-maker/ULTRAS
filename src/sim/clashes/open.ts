/**
 * Opening and running a clash (sez. 18.2). ENTRY POINT for trips and events (Sonnet):
 *
 *   openClash(ctx, { place, opponentClubId, ...options }) -> OpenClashResult
 *
 * Who decides:
 *   - protagonist present and level >= balance clashes.decision.groupLevel: a decision with the
 *     group choices (confront, avoid, withdraw, negotiate, reinforcements, ambush);
 *     an `opportunity` (home ambush) offers ambush, confront, reinforcements or letPass instead,
 *     and letting them pass costs nothing (no clash record);
 *   - otherwise the leader chooses (leaderChoice); if it comes to a fight and the protagonist is
 *     there, he gets a decision on his own stance (front, rear, protect, flee);
 *   - protagonist absent: everything is resolved at once (only messages and news).
 * A truce with them stops it here, whoever wanted it: { ok: false }, unless somebody breaks it (sim/rivals/truces.ts).
 * Illegal loot: keep / discard decision (decision.lootLevel) or the leader's call.
 * Decisions use the inbox 'decision' messages and the usual resolveDecision command
 * (sim/clashes/decision.ts plugs into sim/events/engine.ts and views.ts).
 * Every draw uses ctx.rng.
 */
import { curvaGroups } from '@/sim/curva/queries';
import { addDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { newId } from '@/core/world';
import { memberLevel } from '@/sim/career/roles';
import { hasClub } from '@/sim/football/defs';
import { lot } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { groupLeaderId, protagonistGroupId } from '@/sim/group/queries';
import { getProtagonist, hasActiveDaspo, isInjured } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';
import { truceStops } from '@/sim/rivals/truces';
import { takenTo } from '@/sim/support/brought';
import { applyClash, clubName, finalizeClash, helpParams, settleLoot } from './consequences';
import { alliesFor } from './allies';
import { fanbaseNumbers, groupSize, reinforcementsFor, sidePowers } from './power';
import { groupChoiceOutcome, winOdds, drawFight } from './resolve';
import { factorEdges } from './phases';
import type {
  ClashAlly,
  ClashContext,
  ClashGround,
  ClashGroupChoice,
  ClashPlace,
  ClashRecord,
  ClashStage,
  ClashStance,
  LootEntry,
  PendingClash,
} from './types';

const INBOX = ['inbox', 'clash', 'decision'].join('.');
const ERR = ['error', 'clash'].join('.');

export interface OpenClashInput {
  place: ClashPlace;
  opponentClubId: string;
  /** Default: the protagonist's (affiliated) group. */
  groupId?: string;
  /** Default: from matchId (home match -> 'home', away -> 'away'), otherwise 'neutral'. */
  ground?: ClashGround;
  matchId?: string | null;
  /** Default: group size x place turnout (x opponent.ownAwayShare when we travel). */
  ownNumbers?: number;
  /** Default: their fanbase x place opponentTurnout (x opponent.awayShare when they travel). */
  opponentNumbers?: number;
  escort?: boolean;
  ambushed?: boolean;
  canAmbush?: boolean;
  /** We found the chance ourselves (ClashContext.opportunity). */
  opportunity?: boolean;
  /** Default false: set it on matchdays / trips when the pezza travels with the group. */
  pezzaPresent?: boolean;
  /** Default: protagonistCanBeThere(place) — not injured, no active DASPO at stadium places. */
  protagonistPresent?: boolean;
  /** Material with the group (item id -> units). Default: what it takes to matchId (sim/support/brought.ts). */
  items?: Record<string, number>;
  /** We have come to help them (ClashContext.joint). */
  jointWith?: ClashAlly;
  /** What the way there did to our people (ClashContext.travel). */
  travel?: ClashContext['travel'];
}

export type OpenClashResult =
  | { ok: true; clashId: string; pending: boolean; record: ClashRecord | null }
  | { ok: false; errorKey: string };

/** Places around the stadium: a DASPO keeps the protagonist away (sez. 19). */
const STADIUM_PLACES: readonly ClashPlace[] = ['march', 'prematch', 'outflow'];

/**
 * Default presence of the protagonist: never while injured; at the stadium places not under
 * an active DASPO either. Stations, service areas and the city stay open to a diffidato.
 */
export function protagonistCanBeThere(ctx: Pick<SimContext, 'world'>, place: ClashPlace): boolean {
  const p = getProtagonist(ctx.world);
  if (isInjured(p, ctx.world.date)) return false;
  return !(STADIUM_PLACES.includes(place) && hasActiveDaspo(p, ctx.world.date));
}

/** Away from home: their people at this meeting, proportional to ours (balance opponent.contingent). */
function contingent(ctx: SimContext, input: OpenClashInput, ownNumbers: number): number {
  const { min, max } = ctx.data.balance.clashes.opponent.contingent[
    input.place === 'march' || input.place === 'prematch' || input.place === 'outflow' ? 'stadium' : 'road'
  ];
  const u = lot(ctx.world.seed, ctx.world.date, lotKey('clashes', 'contingent'), input.opponentClubId, input.place);
  return Math.round(ownNumbers * (min + (max - min) * u));
}

export function buildClashContext(ctx: SimContext, input: OpenClashInput, groupId: string): ClashContext {
  const { world, data } = ctx;
  const cfg = data.balance.clashes;
  const group = world.groups[groupId]!;
  const matchId = input.matchId ?? null;
  let ground: ClashGround = input.ground ?? 'neutral';
  if (!input.ground && matchId) {
    const loc = findMatch(world, matchId);
    if (loc) ground = loc.match.home === world.followedClubId && !loc.match.neutral ? 'home' : loc.match.neutral ? 'neutral' : 'away';
  }
  const place = cfg.places[input.place];
  const ownNumbers =
    input.ownNumbers ?? Math.max(1, Math.round(groupSize(group) * place.turnout * (ground === 'away' ? cfg.opponent.ownAwayShare : 1)));
  const fanbase = fanbaseNumbers(world, input.opponentClubId);
  const turnout = Math.round(
    (fanbase > 0 ? fanbase : cfg.opponent.fallbackNumbers) * place.opponentTurnout * (ground === 'home' ? cfg.opponent.awayShare : 1),
  );
  const opponentNumbers =
    input.opponentNumbers ?? Math.max(1, ground === 'home' ? turnout : Math.min(turnout, contingent(ctx, input, ownNumbers)));
  const context: ClashContext = {
    place: input.place,
    ground,
    opponentClubId: input.opponentClubId,
    groupId,
    matchId,
    ownNumbers,
    opponentNumbers,
    escort: input.escort ?? false,
    ambushed: input.ambushed ?? false,
    canAmbush: (input.canAmbush ?? false) && !(input.ambushed ?? false),
    ...(input.opportunity ? { opportunity: true } : {}),
    pezzaPresent: input.pezzaPresent ?? false,
    protagonistPresent: input.protagonistPresent ?? protagonistCanBeThere(ctx, input.place),
    items: { ...(input.items ?? (matchId ? takenTo(world, data, group, matchId) : {})) },
  };
  if (input.travel) context.travel = { ...input.travel };
  if (input.jointWith) Object.assign(context, { joint: true, allies: [{ ...input.jointWith }] });
  else context.allies = alliesFor(world, data, context);
  return context;
}

function protagonistDecidesGroup(ctx: SimContext, context: ClashContext): boolean {
  return context.protagonistPresent && memberLevel(ctx.data, getProtagonist(ctx.world)) >= ctx.data.balance.clashes.decision.groupLevel;
}

/** Group choices open in this context. */
export function availableGroupChoices(ctx: Pick<SimContext, 'world' | 'data'>, context: ClashContext): ClashGroupChoice[] {
  // They asked us to be there: either we are, or we leave them on their own.
  if (context.joint) return ['confront', 'withdraw'];
  const out: ClashGroupChoice[] = context.opportunity
    ? ['confront', 'letPass']
    : ['confront', 'avoid', 'withdraw', 'negotiate'];
  if (reinforcementsFor(ctx.world, ctx.data, context).numbers > 0) out.push('reinforcements');
  if (context.canAmbush && !context.ambushed) out.push('ambush');
  return out;
}

/** The leader's choice when the protagonist does not decide (balance clashes.ai). */
export function leaderChoice(ctx: SimContext, context: ClashContext): ClashGroupChoice {
  const { world, data } = ctx;
  const cfg = data.balance.clashes.ai;
  const group = world.groups[context.groupId]!;
  const leaderId = groupLeaderId(group);
  const aggression = (leaderId ? world.members[leaderId]?.attributes.aggression : undefined) ?? 10;
  const f = Math.max(0.2, 1 - (aggression - 10) * cfg.aggressionWeight);
  const choices = availableGroupChoices(ctx, context);
  // Our own chance: judged with the surprise on our side, and dropped if it is not good enough.
  // He gave his word to who is standing next to him.
  if (context.joint) return 'confront';
  const base = sidePowers(world, data, context, context.opportunity ? 'ambush' : 'confront');
  const ratio = base.own / Math.max(1e-6, base.opponent);
  if (ratio >= cfg.confrontRatio * f) return choices.includes('ambush') ? 'ambush' : 'confront';
  if (choices.includes('reinforcements')) {
    const r = sidePowers(world, data, context, 'reinforcements');
    if (r.own / Math.max(1e-6, r.opponent) >= cfg.confrontRatio * f) return 'reinforcements';
  }
  if (context.opportunity) return 'letPass';
  if (ratio < cfg.avoidRatio * f) return context.ambushed ? 'confront' : 'avoid';
  return ctx.rng.float() < 1 - cfg.negotiateChance ? 'confront' : 'negotiate';
}

function negotiator(ctx: SimContext, context: ClashContext): Member | null {
  if (protagonistDecidesGroup(ctx, context)) return getProtagonist(ctx.world);
  const id = groupLeaderId(ctx.world.groups[context.groupId]!);
  return id ? (ctx.world.members[id] ?? null) : null;
}

function openDecision(
  ctx: SimContext,
  stage: ClashStage,
  id: string,
  context: ClashContext,
  extra: { groupChoice?: ClashGroupChoice | null; caughtOff?: boolean; record?: ClashRecord | null; loot?: LootEntry[] } = {},
): PendingClash {
  const { world, data } = ctx;
  const textKey = stage === 'group' && context.opportunity ? 'opportunity' : stage;
  const pending: PendingClash = {
    id,
    stage,
    openedOn: world.date,
    expiresOn: addDays(world.date, data.balance.clashes.decision.expiryDays),
    messageId: '',
    context,
    groupChoice: extra.groupChoice ?? null,
    caughtOff: extra.caughtOff ?? false,
    record: extra.record ?? null,
    loot: extra.loot ?? [],
  };
  world.clashes.pending.push(pending);
  // Who may come when the group is asked, who is coming once reinforcements are called.
  const help = context.joint && stage !== 'loot' ? 'coming' : stage === 'group' ? 'offer' : stage === 'stance' && pending.groupChoice === 'reinforcements' ? 'coming' : null;
  const msg = pushMessage(ctx, {
    kind: 'decision',
    titleKey: `${INBOX}.${textKey}.title`,
    bodyKey: `${INBOX}.${textKey}.body`,
    params: {
      opponent: clubName(ctx, context.opponentClubId),
      place: `$t(clash.place.${context.place})`,
      ownNumbers: context.ownNumbers,
      opponentNumbers: context.opponentNumbers,
      choice: pending.groupChoice ? `$t(clash.choice.${pending.groupChoice})` : '',
      items: pending.loot.reduce((a, e) => a + e.quantity, 0),
      ...helpParams(ctx, context, help),
    },
    important: true,
    refId: id,
  });
  pending.messageId = msg.id;
  return pending;
}

/**
 * Runs the clash from a group choice. `stance`: the protagonist's stance, or undefined to ask
 * him (stance stage) when he is there and the group fights.
 */
export function runClash(
  ctx: SimContext,
  id: string,
  context: ClashContext,
  choice: ClashGroupChoice,
  stance: ClashStance | undefined,
  caughtOff?: boolean,
): { pending: boolean; record: ClashRecord | null } {
  // Nothing happens: no fight, no cost, no record.
  if (choice === 'letPass') return { pending: false, record: null };
  const { world, data } = ctx;
  // A stance answer skips the choice draw: the fight was already decided when it was asked.
  let fightCaughtOff = caughtOff ?? false;
  if (caughtOff === undefined) {
    const res = groupChoiceOutcome(world, data, context, choice, negotiator(ctx, context), ctx.rng);
    if (!res.fight) {
      const p = context.protagonistPresent ? 'rear' : null;
      const { record } = applyClash(ctx, { id, context, groupChoice: choice, resolution: res.resolution, powers: null, odds: 0, stance: p }, ctx.rng);
      finalizeClash(ctx, record);
      return { pending: false, record };
    }
    fightCaughtOff = res.caughtOff;
    if (context.protagonistPresent && stance === undefined) {
      openDecision(ctx, 'stance', id, context, { groupChoice: choice, caughtOff: fightCaughtOff });
      return { pending: true, record: null };
    }
  }
  const myStance = context.protagonistPresent ? (stance ?? 'front') : null;
  const p = myStance && myStance !== 'flee' ? getProtagonist(world) : null;
  const powers = sidePowers(world, data, context, choice, { caughtOff: fightCaughtOff, protagonist: p });
  const odds = winOdds(data, powers.own, powers.opponent);
  const { outcome, phases } = drawFight(world, data, context, choice, factorEdges(data, powers), ctx.rng);
  const { record, illegalLoot } = applyClash(
    ctx,
    { id, context, groupChoice: choice, resolution: outcome, powers, odds, stance: myStance, phases },
    ctx.rng,
  );
  if (illegalLoot.length > 0) {
    if (context.protagonistPresent && memberLevel(data, getProtagonist(world)) >= data.balance.clashes.decision.lootLevel) {
      openDecision(ctx, 'loot', id, context, { groupChoice: choice, record, loot: illegalLoot });
      return { pending: true, record };
    }
    settleLoot(ctx, record, illegalLoot, ctx.rng.float() < data.balance.clashes.ai.keepLoot);
  }
  finalizeClash(ctx, record);
  return { pending: false, record };
}

export function openClash(ctx: SimContext, input: OpenClashInput): OpenClashResult {
  const { world, data } = ctx;
  const groupId = input.groupId ?? protagonistGroupId(world);
  const group = groupId ? world.groups[groupId] : undefined;
  if (!groupId || !group || group.dissolvedOn) return { ok: false, errorKey: `${ERR}.noGroup` };
  if (!hasClub(data, input.opponentClubId) || input.opponentClubId === group.clubId)
    return { ok: false, errorKey: `${ERR}.unknownOpponent` };
  // A curva left without groups has nobody to send.
  if (world.fanbases[input.opponentClubId] && curvaGroups(world, input.opponentClubId).length === 0)
    return { ok: false, errorKey: `${ERR}.unknownOpponent` };
  if (truceStops(ctx, input.opponentClubId, input.place)) return { ok: false, errorKey: `${ERR}.truce` };
  const context = buildClashContext(ctx, input, groupId);
  const id = newId(world, 'clash');
  if (protagonistDecidesGroup(ctx, context)) {
    openDecision(ctx, 'group', id, context);
    return { ok: true, clashId: id, pending: true, record: null };
  }
  const choice = leaderChoice(ctx, context);
  const res = runClash(ctx, id, context, choice, undefined);
  return { ok: true, clashId: id, ...res };
}

