import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FocusButton } from '../../components/FocusButton';
import { gameStore } from '../../store/gameStore';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';

/** What can be done, what it means and its button; a blocked one keeps the focus and says why. */
export function ActionRow({
  id,
  name,
  children,
  label,
  blockedKey,
  sharedReasonId = null,
  chosen,
  onPress,
}: {
  /** Focus key of the button and test id of the row. */
  id: string;
  name: string;
  children?: ReactNode;
  label: string;
  blockedKey: string | null;
  /** Element that already says the reason, when it is the same for every row. */
  sharedReasonId?: string | null;
  /** Only for a choice: whether this is the one in force. */
  chosen?: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const reasonId = sharedReasonId ?? `${id}-blocked`;
  return (
    <li className={styles.row} data-testid={id}>
      <div className={cstyles.text}>
        <strong className={cstyles.name}>{name}</strong>
        {children}
        {blockedKey && !sharedReasonId && (
          <p id={reasonId} className={cstyles.sub}>
            {t(blockedKey)}
          </p>
        )}
      </div>
      {/* aria-disabled, not disabled: the focus still gets here, and with it the reason. */}
      <FocusButton
        focusKey={id}
        className={cstyles.action}
        aria-label={`${label}: ${name}`}
        aria-disabled={blockedKey !== null}
        aria-describedby={blockedKey ? reasonId : undefined}
        {...(chosen !== undefined ? { selected: chosen } : {})}
        onPress={() => {
          if (blockedKey === null && !gameStore.getState().busy) onPress();
        }}
      >
        {label}
      </FocusButton>
    </li>
  );
}
