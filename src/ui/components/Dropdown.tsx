/**
 * Drop-down list made of buttons (no native <select>: arrow keys belong to
 * spatial navigation). Picking an option or pressing back closes the list and
 * gives the focus back to the toggle.
 */
import { useState } from 'react';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { Topic } from '../guide/rules';
import { useBackHandler } from '../input/back';
import { FocusButton } from './FocusButton';
import { OptionGroup, type Option } from './OptionGroup';
import styles from './ui.module.css';

export function Dropdown<T extends string>({
  label,
  focusKey,
  options,
  value,
  onChange,
  topic,
}: {
  label: string;
  focusKey: string;
  options: ReadonlyArray<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  /** What it is for (guide.<topic>). */
  topic?: Topic;
}) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    void setFocus(focusKey);
  };
  const current = options.find((o) => o.value === value)?.label ?? '';

  return (
    <div className={styles.dropdown}>
      <FocusButton focusKey={focusKey} aria-expanded={open} hint={topic && { topic, name: label }} onPress={() => setOpen(!open)}>
        {label}: {current} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </FocusButton>
      {open && (
        <DropdownList onBack={close}>
          <OptionGroup
            label={label}
            value={value}
            options={options}
            onChange={(v) => {
              onChange(v);
              close();
            }}
          />
        </DropdownList>
      )}
    </div>
  );
}

/** Mounted only while the list is open, so that back closes the list first. */
function DropdownList({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  useBackHandler(onBack);
  return <>{children}</>;
}
