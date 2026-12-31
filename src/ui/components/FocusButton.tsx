/**
 * Standard button wired to spatial navigation. Every interactive element in
 * the app is a FocusButton / FocusInput / FocusRegion child, so it is
 * reachable with controller, keyboard and touch. Enter/A "presses" the button
 * (norigin consumes the Enter key, so we click the node ourselves).
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { Hint, type Side } from './Explain';
import { FactBox } from '../guide/RoleSheet';
import type { Topic } from '../guide/rules';
import styles from './ui.module.css';

/** A box about the button (Explain.tsx): what it says (guide.<topic>) and its name. */
export interface HintText {
  topic: Topic;
  name: string;
  side?: Side;
}

export interface FocusButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'className'> {
  onPress?: () => void;
  /** Arrow pressed on it; false = handled here, the focus does not move by itself. */
  onArrow?: (direction: string) => boolean;
  focusKey?: string;
  variant?: 'default' | 'primary' | 'danger' | 'nav';
  selected?: boolean;
  className?: string;
  hint?: HintText;
  children?: ReactNode;
}

export function FocusButton({
  onPress,
  onArrow,
  focusKey,
  variant = 'default',
  selected = false,
  className,
  hint,
  disabled,
  children,
  type = 'button',
  ...rest
}: FocusButtonProps) {
  // Off, but it can say what it is for: the focus still gets here, so that key H and button Y explain it too.
  const told = disabled === true && hint !== undefined;
  const { ref, focused, focusSelf } = useFocusable<object, HTMLButtonElement>({
    ...(focusKey ? { focusKey } : {}),
    focusable: !disabled || told,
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
      disabled={disabled && !told}
      {...(told ? { 'aria-disabled': true } : {})}
      className={classes}
      onClick={() => {
        focusSelf();
        if (!told) onPress?.();
      }}
    >
      {children}
      {hint && <Hint anchor={ref} side={hint.side} box={() => <FactBox {...hint} />} />}
    </button>
  );
}
