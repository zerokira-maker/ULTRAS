import { useEffect, useRef } from 'react';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';

/**
 * A card opened from a message sits under a whole table: brings it into view and
 * focuses the way back ('member-back'), or the link would seem to lead to the list.
 */
export function useArrival(memberId: string, arrived: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!arrived) return;
    ref.current?.scrollIntoView({ block: 'start' });
    void setFocus('member-back');
  }, [arrived, memberId]);
  return ref;
}
