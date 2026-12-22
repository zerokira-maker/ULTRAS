/**
 * Choices the protagonist has to make before time moves on (as in FM): event and
 * clash decisions, role proposals, split offers, and tasks due today with no
 * approach chosen. Continue does not advance while one is waiting.
 */
import type { ID, World } from './world';
import type { Protagonist } from '@/sim/members/types';

/** Inbox message of the oldest waiting choice, null when nothing is waiting. */
export function blockingMessageId(world: World): ID | null {
  const waiting = new Set<ID>();
  for (const d of world.events.pending) waiting.add(d.messageId);
  for (const c of world.clashes.pending) waiting.add(c.messageId);

  const career = (world.members[world.protagonistId] as Protagonist | undefined)?.career;
  if (career) {
    const p = world.members[world.protagonistId] as Protagonist;
    const groupId = p.groupId ?? career.affiliatedGroupId;
    // Only offers the UI can still show (same group), else there is nothing to answer.
    for (const pr of career.proposals) if (pr.groupId === groupId) waiting.add(pr.messageId);
    if (career.splitOffer && groupId) waiting.add(career.splitOffer.messageId);
    for (const t of career.tasks)
      if (t.approachId === null && t.dueOn <= world.date) waiting.add(t.messageId);
  }

  if (waiting.size === 0) return null;
  // Only a message still in the inbox can be answered.
  return world.inbox.find((m) => waiting.has(m.id))?.id ?? null;
}
