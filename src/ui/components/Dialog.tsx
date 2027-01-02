/**
 * Modal dialog: focus trap (spatial navigation boundary + Tab wrap), Esc / B
 * closes it, the rest of the app is inert while open, and focus returns to the
 * element that opened it.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { getCurrentFocusKey, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { useBackHandler } from '../input/back';
import { uiStore } from '../uiStore';
import { FocusButton } from './FocusButton';
import { FocusRegion } from './FocusRegion';
import styles from './ui.module.css';

export interface DialogProps {
  title: string;
  children?: ReactNode;
  onClose: () => void;
  actions: ReactNode;
  /** Focus key of the control to focus first (default: first control). */
  initialFocusKey?: string;
}

export function Dialog({ title, children, onClose, actions, initialFocusKey }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  useBackHandler(onClose);

  useEffect(() => {
    const previousKey = getCurrentFocusKey();
    const previousElement = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    uiStore.getState().addModal(1);
    return () => {
      root?.removeAttribute('inert');
      uiStore.getState().addModal(-1);
      // Restore focus once the dialog is gone.
      setTimeout(() => {
        if (previousElement && document.contains(previousElement)) {
          previousElement.focus();
          // Through the library as well, or 300 ms later it moves the focus to the first control of the screen.
          // A control switched off by the answer just given cannot take it, but the library must still know where it was.
          const off = document.activeElement === document.body && previousElement instanceof HTMLButtonElement && previousElement.disabled;
          if (previousKey && (off || document.activeElement === previousElement)) void setFocus(previousKey);
        } else if (previousKey) void setFocus(previousKey);
      }, 0);
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled), input')];
    if (items.length === 0) return;
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className={styles.overlay} onKeyDown={onKeyDown}>
      <div ref={panel} className={styles.dialog} role="dialog" aria-modal="true" aria-label={title}>
        <FocusRegion
          focusKey="dialog"
          boundary
          autoFocus
          {...(initialFocusKey ? { preferredChildFocusKey: initialFocusKey } : {})}
        >
          <h2>{title}</h2>
          <div>{children}</div>
          <div className={styles.dialogActions}>{actions}</div>
        </FocusRegion>
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  title: string;
  body: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}

/** Confirmation for destructive actions: focus starts on Cancel. */
export function ConfirmDialog({ title, body, onConfirm, onCancel, danger = false }: ConfirmDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      initialFocusKey="dialog-cancel"
      actions={
        <>
          <FocusButton focusKey="dialog-cancel" onPress={onCancel}>
            {t('common.cancel')}
          </FocusButton>
          <FocusButton focusKey="dialog-confirm" variant={danger ? 'danger' : 'primary'} onPress={onConfirm}>
            {t('common.confirm')}
          </FocusButton>
        </>
      }
    >
      <p>{body}</p>
    </Dialog>
  );
}
