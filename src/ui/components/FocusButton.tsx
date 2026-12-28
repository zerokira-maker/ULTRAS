/**
 * Standard button wired to spatial navigation. Every interactive element in
 * the app is a FocusButton / FocusInput / FocusRegion child, so it is
 * reachable with controller, keyboard and touch. Enter/A "presses" the button
 * (norigin consumes the Enter key, so we click the node ourselves).
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import styles from './ui.module.css';

export interface FocusButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'className'> {
  onPress?: () => void;
  /** Arrow pressed on it; false = handled here, the focus does not move by itself. */
  onArrow?: (direction: string) => boolean;
  focusKey?: string;
  variant?: 'default' | 'primary' | 'danger' | 'nav';
  selected?: boolean;
  className?: string;
  children?: ReactNode;
}

export function FocusButton({
  onPress,
  onArrow,
  focusKey,
  variant = 'default',
  selected = false,
  className,
  disabled,
  children,
  type = 'button',
  ...rest
}: FocusButtonProps) {
  const { ref, focused, focusSelf } = useFocusable<object, HTMLButtonElement>({
    ...(focusKey ? { focusKey } : {}),
    focusable: !disabled,
    ...(onArrow ? { onArrowPress: onArrow } : {}),
    onEnterPress: () => ref.current?.click(),
  });
  const classes = [
    styles.button,
    variant !== 'default' ? styles[variant] : '',
    selected ? styles.selected : '',
    focused ? styles.focused : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      disabled={disabled}
      className={classes}
      onClick={() => {
        focusSelf();
        onPress?.();
      }}
    >
      {children}
    </button>
  );
}
