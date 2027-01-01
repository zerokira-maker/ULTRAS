/** Pieces shared by the tabs of the justice screen. */
import type { ReactNode } from 'react';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { useTranslation } from 'react-i18next';
import type { Outlook } from '@/sim/law/views';
import { Tag } from '../media/Parts';
import { OUTLOOK_MARK } from './logic';
import uiStyles from '../../components/ui.module.css';
import jstyles from './justice.module.css';

export function OutlookTag({ outlook }: { outlook: Outlook }) {
  const { t } = useTranslation();
  return (
    <Tag
      mark={OUTLOOK_MARK[outlook]}
      label={t(`justiceUi.outlook.${outlook}`)}
      className={jstyles[outlook] ?? ''}
    />
  );
}

/** A label that has no capital letter of its own. */
export function Cap({ children }: { children: ReactNode }) {
  return <span className={jstyles.cap}>{children}</span>;
}

/** Moves the box of a table wider than it by half its width. False when there is nothing more on that side. */
function scrollSideways(row: HTMLElement | null, direction: string): boolean {
  const box = row?.closest('table')?.parentElement;
  if (!box || (direction !== 'left' && direction !== 'right')) return false;
  const room = direction === 'right' ? box.scrollWidth - box.clientWidth - box.scrollLeft : box.scrollLeft;
  if (room < 1) return false;
  box.scrollBy({ left: (direction === 'right' ? 1 : -1) * (box.clientWidth / 2) });
  return true;
}

/**
 * Table row that only takes the focus, as FocusStop does in a list: a controller scrolls by moving it.
 * Left and right scroll a table that does not fit, before leaving it.
 */
export function FocusRow({ children, focusKey, marked = false }: { children: ReactNode; focusKey?: string; marked?: boolean }) {
  const { ref, focused } = useFocusable<object, HTMLTableRowElement>({
    ...(focusKey ? { focusKey } : {}),
    onArrowPress: (direction): boolean => !scrollSideways(ref.current, direction),
  });
  return (
    <tr
      ref={ref}
      tabIndex={-1}
      data-marked={marked || undefined}
      className={[focused ? `${uiStyles.focused} ${jstyles.row}` : '', marked ? jstyles.marked : ''].filter(Boolean).join(' ') || undefined}
    >
      {children}
    </tr>
  );
}
