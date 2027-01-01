import { useEffect, useRef } from 'react';
import { doesFocusableExist, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { uiStore, useUiStore } from '../../uiStore';

export const memberRowKey = (memberId: string) => `member-row-${memberId}`;

/**
 * A card sits under a whole table: when somebody asks for it (a name anywhere, a row, a message) it comes into
 * view and its way back takes the focus, or the link would seem to lead to the list. `ready`: the card shown is
 * the one asked for.
 */
export function useArrival(ready: boolean) {
  const ref = useRef<HTMLElement>(null);
  const sought = useUiStore((s) => s.memberSought);
  useEffect(() => {
    if (!ready || !sought) return;
    uiStore.setState({ memberSought: false });
    ref.current?.scrollIntoView({ block: 'start' });
    void setFocus(doesFocusableExist('member-back') ? 'member-back' : 'member-list');
  }, [ready, sought]);
  return ref;
}

/** Back up to the row of the card, or to the top of the screen when the filters hide it. */
export function backToList(memberId: string): void {
  const key = memberRowKey(memberId);
  if (!doesFocusableExist(key)) {
    void setFocus('members-search');
    return;
  }
  void setFocus(key).then(() => document.activeElement?.scrollIntoView({ block: 'center' }));
}
