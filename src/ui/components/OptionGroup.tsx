/** Single-choice selector made of buttons (no native <select>: arrow keys belong to spatial navigation). */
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
  disabled = false,
}: {
  options: ReadonlyArray<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className={styles.group} role="radiogroup" aria-label={label}>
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
}
