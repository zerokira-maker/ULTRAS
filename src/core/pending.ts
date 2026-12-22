/**
 * Choices the protagonist has to make before time moves on (as in FM): event and
 * clash decisions, role proposals, split offers, and tasks due today with no
 * approach chosen. Continue does not advance while one is waiting.
 */
import type { GameDate } from './date';
import type { ID, World } from './world';
import type { Protagonist } from '@/sim/members/types';

/** Messages of the choices that wait from the moment they arrive (tasks wait only when due). */
function openChoices(world: World): Set<ID> {
  const waiting = new Set<ID>();
  for (const d of world.events.pending) waiting.add(d.messageId);
  for (const c of world.clashes.pending) waiting.add(c.messageId);

  const p = world.members[world.protagonistId] as Protagonist | undefined;
  if (p?.career) {
    const groupId = p.groupId ?? p.career.affiliatedGroupId;
    // Only offers the UI can still show (same group), else there is nothing to answer.
    for (const pr of p.career.proposals) if (pr.groupId === groupId) waiting.add(pr.messageId);
    if (p.career.splitOffer && groupId) waiting.add(p.career.splitOffer.messageId);
  }
  return waiting;
}

/**
 * A choice raised while closing `closed` is first seen, and answered, the next
 * day: its message takes today's date, the same as what follows from the answer.
 */
export function dateOpenChoices(world: World, closed: GameDate): void {
  const waiting = openChoices(world);
  for (const m of world.inbox) if (waiting.has(m.id) && m.date === closed) m.date = world.date;
}

/** Inbox message of the oldest waiting choice, null when nothing is waiting. */
export function blockingMessageId(world: World): ID | null {
  const waiting = openChoices(world);
  const p = world.members[world.protagonistId] as Protagonist | undefined;
  for (const t of p?.career?.tasks ?? [])
    if (t.approachId === null && t.dueOn <= world.date) waiting.add(t.messageId);

  if (waiting.size === 0) return null;
  // Only a message still in the inbox can be answered.
  return world.inbox.find((m) => waiting.has(m.id))?.id ?? null;
}
