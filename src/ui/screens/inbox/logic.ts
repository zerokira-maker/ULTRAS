/** Pure helpers of the inbox screen. */
import type { InboxMessage } from '@/core/world';

/**
 * The message waiting for the reader: the blocking choice, else the oldest unread
 * one. Null when everything is read. `inbox` is newest first (snapshot order).
 */
export function messageToRead(inbox: readonly InboxMessage[], blockedBy: string | null): string | null {
  return blockedBy ?? inbox.filter((m) => !m.read).pop()?.id ?? null;
}
