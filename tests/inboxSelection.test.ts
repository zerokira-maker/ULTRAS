/** Which message the inbox moves to: the blocking choice, else the oldest unread one. */
import { describe, expect, it } from 'vitest';
import type { InboxMessage } from '@/core/world';
import { messageToRead } from '@/ui/screens/inbox/logic';

/** Newest first, like the snapshot: `msg(id, read)`. */
function msg(id: string, read: boolean): InboxMessage {
  return { id, date: '2026-07-01', kind: 'info', titleKey: id, bodyKey: id, params: {}, important: false, read };
}

const inbox = [msg('new', false), msg('middle', true), msg('old', false), msg('oldest', true)];

describe('messageToRead', () => {
  it('is the oldest unread message', () => {
    expect(messageToRead(inbox, null)).toBe('old');
  });

  it('is the blocking choice before anything else, read or not', () => {
    expect(messageToRead(inbox, 'middle')).toBe('middle');
  });

  it('is nothing when everything is read', () => {
    expect(messageToRead([msg('a', true)], null)).toBeNull();
    expect(messageToRead([], null)).toBeNull();
  });
});
