/**
 * Clash decisions through the standard inbox decision flow (sez. 24 mechanism):
 * the message is kind 'decision' with refId = clash id; the UI shows it with getDecision()
 * and answers with the usual { type: 'resolveDecision', messageId, choiceId } command.
 * sim/events/engine.ts resolveDecision() and sim/events/views.ts getDecision() delegate here
 * when the refId is a pending clash.
 *
 * Choices (labels): group  clash.choice.<confront|avoid|withdraw|negotiate|reinforcements|ambush|letPass>
 *                   stance clash.stance.<front|rear|protect|flee>
 *                   loot   clash.loot.<keep|discard>
 * Defaults on expiry (clashes system, next day): group -> leader's choice, stance -> rear,
 * loot -> discard.
 */
import type { CommandResult } from '@/core/commands';
import type { SimContext } from '@/core/system';
import type { InboxMessage, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { CLASH_STANCES } from '@/data/schemas/clashesBalance';
import type { RiskHint } from '@/data/schemas/people';
import { availableGroupChoices, leaderChoice, runClash } from './open';
import { finalizeClash, settleLoot } from './consequences';
import { sidePowers } from './power';
import { avoidChance, negotiateChance, policeChance, winOdds } from './resolve';
import type { ClashContext, ClashGroupChoice, ClashStance, PendingClash } from './types';
import { clashRiskFactor } from '@/sim/career/condition';
import { getProtagonist } from '@/sim/members/people';

const ERR = ['error', 'events'].join('.');

export interface ClashChoiceView {
  id: string;
  textKey: string;
  riskHint: RiskHint | null;
  available: boolean;
}

export function pendingClashOf(world: World, msg: Pick<InboxMessage, 'refId'>): PendingClash | null {
  if (!msg.refId || !world.clashes) return null;
  return world.clashes.pending.find((c) => c.id === msg.refId) ?? null;
}

function hint(data: GameData, bad: number): RiskHint {
  const d = data.balance.clashes.decision;
  return bad >= d.hintHigh ? 'high' : bad >= d.hintMedium ? 'medium' : 'low';
}

/** Rough chance of a bad fight (police, defeat, flight) for a choice: no RNG, UI hint only. */
export function fightRisk(world: World, data: GameData, context: ClashContext, choice: ClashGroupChoice): number {
  const p = sidePowers(world, data, context, choice);
  const police = policeChance(world, data, context, choice);
  return police + (1 - police) * (1 - winOdds(data, p.own, p.opponent));
}

function groupChoiceRisk(world: World, data: GameData, context: ClashContext, choice: ClashGroupChoice): number {
  const fight = (c: ClashGroupChoice) => fightRisk(world, data, context, c);
  switch (choice) {
    case 'letPass':
      return 0;
    case 'withdraw':
      return context.ambushed ? fight('confront') : 0;
    case 'avoid':
      return (1 - avoidChance(data, context)) * fight('confront');
    case 'negotiate':
      // Group stage: the protagonist leads the talks.
      return (1 - negotiateChance(world, data, context, getProtagonist(world))) * fight('confront');
    default:
      return fight(choice);
  }
}

export function clashChoices(world: World, data: GameData, c: PendingClash): ClashChoiceView[] {
  if (c.stage === 'group') {
    const open = availableGroupChoices({ world, data }, c.context);
    const all: ClashGroupChoice[] = c.context.opportunity
      ? ['ambush', 'confront', 'reinforcements', 'letPass']
      : ['confront', 'avoid', 'withdraw', 'negotiate', 'reinforcements', 'ambush'];
    return all.map((id) => ({
      id,
      textKey: `clash.choice.${id}`,
      riskHint: open.includes(id) ? hint(data, groupChoiceRisk(world, data, c.context, id)) : null,
      available: open.includes(id),
    }));
  }
  if (c.stage === 'stance') {
    const worse = clashRiskFactor(data, getProtagonist(world));
    return CLASH_STANCES.map((id) => {
      const st = data.balance.clashes.stances[id];
      const risk = Math.max(st.injury, st.arrest) * worse;
      return { id, textKey: `clash.stance.${id}`, riskHint: risk >= 1.5 ? 'high' : risk >= 1 ? 'medium' : 'low', available: true };
    });
  }
  return [
    { id: 'keep', textKey: 'clash.loot.keep', riskHint: 'medium', available: true },
    { id: 'discard', textKey: 'clash.loot.discard', riskHint: 'low', available: true },
  ];
}

function defaultChoice(ctx: SimContext, c: PendingClash): string {
  if (c.stage === 'group') return leaderChoice(ctx, c.context);
  if (c.stage === 'stance') return 'rear';
  return 'discard';
}

/** Answers a clash decision (called by the resolveDecision command and by expiry). */
export function resolveClashDecision(
  ctx: SimContext,
  msg: InboxMessage,
  choiceId: string | null,
  auto: boolean,
): CommandResult {
  const { world, data } = ctx;
  const c = pendingClashOf(world, msg);
  if (!c) return { ok: false, errorKey: `${ERR}.decisionNotFound` };
  const choices = clashChoices(world, data, c);
  const id = choiceId ?? defaultChoice(ctx, c);
  const choice = choices.find((x) => x.id === id);
  if (!choice) return { ok: false, errorKey: `${ERR}.unknownChoice` };
  if (!choice.available && !auto) return { ok: false, errorKey: `${ERR}.choiceUnavailable` };

  world.clashes.pending = world.clashes.pending.filter((x) => x.id !== c.id);
  msg.resolved = true;
  msg.read = true;
  msg.resolution = { choiceId: choice.id, textKey: choice.textKey, auto };

  if (c.stage === 'group') {
    const g = (choice.available ? choice.id : leaderChoice(ctx, c.context)) as ClashGroupChoice;
    // The leader at the front: the protagonist who leads takes the front line.
    runClash(ctx, c.id, c.context, g, c.context.protagonistPresent ? 'front' : undefined);
  } else if (c.stage === 'stance') {
    runClash(ctx, c.id, c.context, c.groupChoice ?? 'confront', choice.id as ClashStance, c.caughtOff);
  } else if (c.record) {
    settleLoot(ctx, c.record, c.loot, choice.id === 'keep');
    finalizeClash(ctx, c.record);
  }
  return { ok: true };
}

/** Clash decisions not answered by expiresOn take the default choice. */
export function expireClashDecisions(ctx: SimContext): void {
  const due = ctx.world.clashes.pending.filter((c) => c.expiresOn < ctx.world.date);
  for (const c of due) {
    const msg = ctx.world.inbox.find((m) => m.id === c.messageId);
    const res = msg ? resolveClashDecision(ctx, msg, null, true) : { ok: false };
    if (!res.ok) ctx.world.clashes.pending = ctx.world.clashes.pending.filter((x) => x.id !== c.id);
  }
}
