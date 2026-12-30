/**
 * Inbox helpers. Every system that talks to the protagonist goes through
 * pushMessage(): it assigns a deterministic id, raises the right interrupt and
 * keeps the inbox within balance/inbox.json maxMessages.
 */
import type { SimContext } from './system';
import { newId, type ID, type InboxKind, type InboxMessage, type MessagePerson, type TextParams, type World } from './world';

export interface NewInboxMessage {
  /** Only for messages that must not move the ids of the engine (sim/group/pet.ts). */
  id?: ID;
  kind: InboxKind;
  titleKey: string;
  bodyKey: string;
  params?: TextParams;
  /** Characters the texts name, linked to their profile. */
  people?: MessagePerson[];
  /** Freed roles the message offers to apply for. */
  vacancies?: string[];
  /** Important messages raise the 'importantMessage' interrupt. */
  important?: boolean;
  /** Domain object (decision id, task id). */
  refId?: string;
}

export function pushMessage(ctx: SimContext, input: NewInboxMessage): InboxMessage {
  const { world } = ctx;
  const message: InboxMessage = {
    id: input.id ?? newId(world, 'msg'),
    date: world.date,
    kind: input.kind,
    titleKey: input.titleKey,
    bodyKey: input.bodyKey,
    params: { ...(input.params ?? {}) },
    important: input.important ?? false,
    read: false,
  };
  if (input.kind === 'decision') message.resolved = false;
  if (input.refId !== undefined) message.refId = input.refId;
  if (input.people?.length) message.people = input.people.map((p) => ({ ...p }));
  if (input.vacancies?.length) message.vacancies = [...input.vacancies];

  world.inbox.push(message);
  pruneInbox(world, ctx.data.balance.inbox.maxMessages);
  ctx.bus.emit('inbox:added', { message });

  if (message.kind === 'decision') ctx.interrupt('decision', message.id);
  else if (message.important) ctx.interrupt('importantMessage', message.id);
  return message;
}

export function isPendingDecision(m: InboxMessage): boolean {
  return m.kind === 'decision' && m.resolved !== true;
}

/** Drops oldest read messages first, then oldest unread ones. Pending decisions are never dropped. */
export function pruneInbox(world: World, max: number): void {
  let excess = world.inbox.length - max;
  if (excess <= 0) return;
  for (const pass of [(m: InboxMessage) => m.read, () => true]) {
    world.inbox = world.inbox.filter((m) => {
      if (excess > 0 && !isPendingDecision(m) && pass(m)) {
        excess -= 1;
        return false;
      }
      return true;
    });
    if (excess <= 0) return;
  }
}
