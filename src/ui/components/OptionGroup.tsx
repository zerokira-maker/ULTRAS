/** Single-choice selector made of buttons (no native <select>: arrow keys belong to spatial navigation). */
import { FocusButton } from './FocusButton';
import styles from './ui.module.css';

export interface Option<T extends string> {
  value: T;
  label: string;
}

export function OptionGroup<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: ReadonlyArray<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className={styles.group} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <FocusButton
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          selected={o.value === value}
          onPress={() => onChange(o.value)}
        >
          {o.label}
        </FocusButton>
      ))}
    </div>
  );
}
