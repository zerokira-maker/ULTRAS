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

/** Table row that only takes the focus, as FocusStop does in a list: a controller scrolls by moving it. */
export function FocusRow({ children }: { children: ReactNode }) {
  const { ref, focused } = useFocusable<object, HTMLTableRowElement>();
  return (
    <tr ref={ref} tabIndex={-1} className={focused ? `${uiStyles.focused} ${jstyles.row}` : undefined}>
      {children}
    </tr>
  );
}
