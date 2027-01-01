/** Single-choice selector made of buttons (no native <select>: arrow keys belong to spatial navigation). */
import { useId } from 'react';
import { FocusButton } from './FocusButton';
import type { Topic } from '../guide/rules';
import styles from './ui.module.css';

export interface Option<T extends string> {
  value: T;
  label: string;
  /** What choosing it means (guide.<topic>). */
  topic?: Topic;
}

export function OptionGroup<T extends string>({
  options,
  value,
  onChange,
  label,
  titled = false,
  disabled = false,
}: {
  options: ReadonlyArray<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** Shows the label above the choices: in a form, where nothing else says what they are about. */
  titled?: boolean;
  disabled?: boolean;
}) {
  const titleId = useId();
  const group = (
    <div className={styles.group} role="radiogroup" {...(titled ? { 'aria-labelledby': titleId } : { 'aria-label': label })}>
      {options.map((o) => (
        <FocusButton
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          selected={o.value === value}
          disabled={disabled}
          hint={o.topic && { topic: o.topic, name: o.label }}
          onPress={() => onChange(o.value)}
        >
          {o.label}
        </FocusButton>
      ))}
    </div>
  );
  if (!titled) return group;
  return (
    <div className={styles.titledGroup}>
      <span id={titleId}>{label}</span>
      {group}
    </div>
  );
}
