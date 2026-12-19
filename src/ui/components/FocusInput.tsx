import type { InputHTMLAttributes } from 'react';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import styles from './ui.module.css';

export function FocusInput({
  focusKey,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & { focusKey?: string; className?: string }) {
  const { ref, focused } = useFocusable<object, HTMLInputElement>({
    ...(focusKey ? { focusKey } : {}),
    onEnterPress: () => {
      ref.current?.focus();
      ref.current?.select();
    },
  });
  return (
    <input
      {...rest}
      data-focus-key={focusKey}
      ref={ref}
      className={[styles.input, focused ? styles.focused : '', className ?? ''].filter(Boolean).join(' ')}
    />
  );
}
