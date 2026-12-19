/**
 * Container that groups focusables (sidebar, content, dialog). On mount it can
 * take the initial focus; `boundary` traps navigation inside (dialogs).
 */
import { useEffect, type ReactNode } from 'react';
import { FocusContext, useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import styles from './ui.module.css';

export interface FocusRegionProps {
  focusKey: string;
  children: ReactNode;
  className?: string;
  boundary?: boolean;
  autoFocus?: boolean;
  preferredChildFocusKey?: string;
  role?: string;
  'aria-label'?: string;
}

export function FocusRegion({
  focusKey,
  children,
  className,
  boundary = false,
  autoFocus = false,
  preferredChildFocusKey,
  role,
  'aria-label': ariaLabel,
}: FocusRegionProps) {
  const { ref, focusSelf, focusKey: key } = useFocusable<object, HTMLDivElement>({
    focusKey,
    isFocusBoundary: boundary,
    saveLastFocusedChild: !boundary,
    ...(preferredChildFocusKey ? { preferredChildFocusKey } : {}),
  });
  useEffect(() => {
    if (autoFocus) focusSelf();
  }, [autoFocus, focusSelf]);
  return (
    <FocusContext.Provider value={key}>
      <div ref={ref} className={`${styles.region} ${className ?? ''}`} role={role} aria-label={ariaLabel}>
        {children}
      </div>
    </FocusContext.Provider>
  );
}
