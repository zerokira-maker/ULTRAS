/** Pieces shared by the tabs of the media screen. */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDate } from '@/core/date';
import { FocusButton } from '../../components/FocusButton';
import { gameStore } from '../../store/gameStore';
import { commonPause, noteKey, openFirst, type Blockable } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import mstyles from './media.module.css';

export function Tag({ mark, label, className }: { mark?: string; label: string; className?: string }) {
  return (
    <span className={`${mstyles.tag} ${className ?? ''}`}>
      {mark && <span aria-hidden="true">{mark}</span>}
      {label}
    </span>
  );
}

/** A reason and, for a pause, the day it is over. */
export function useBlockText() {
  const { t } = useTranslation();
  return (key: string, opensOn: GameDate | null) =>
    opensOn ? `${t(key)} ${t('mediaUi.opensOn', { date: opensOn })}` : t(key);
}

/** What to write about: the open ones first; a blocked one keeps the focus and says why, and until when. */
export function Picker<T extends Blockable>({
  id,
  label,
  items,
  selected,
  focusKeyOf,
  nameOf,
  onSelect,
}: {
  id: string;
  label: string;
  items: readonly T[];
  selected: T | null;
  /** Also the test id. */
  focusKeyOf: (item: T) => string;
  nameOf: (item: T) => string;
  onSelect: (item: T) => void;
}) {
  const blockText = useBlockText();
  const shared = commonPause(items);
  const sharedId = `${id}-shared-blocked`;
  return (
    <>
      {shared && (
        <p id={sharedId} className={styles.notice}>
          {blockText(shared.key, shared.opensOn)}
        </p>
      )}
      <div className={mstyles.picker} role="radiogroup" aria-label={label}>
        {openFirst(items).map((item) => {
          const key = focusKeyOf(item);
          const blocked = item.blockedKey !== null;
          const saidAbove =
            shared !== null && item.blockedKey === shared.key && item.opensOn === shared.opensOn;
          return (
            <FocusButton
              key={key}
              focusKey={key}
              data-testid={key}
              role="radio"
              className={mstyles.pick}
              aria-label={nameOf(item)}
              aria-checked={item === selected}
              aria-disabled={blocked}
              aria-describedby={blocked ? (saidAbove ? sharedId : `${key}-blocked`) : undefined}
              selected={item === selected}
              onPress={() => {
                if (!blocked) onSelect(item);
              }}
            >
              <span>{nameOf(item)}</span>
              {item.blockedKey !== null && !saidAbove && (
                <span id={`${key}-blocked`} className={mstyles.pickNote}>
                  {blockText(noteKey(item.blockedKey), item.opensOn)}
                </span>
              )}
            </FocusButton>
          );
        })}
      </div>
    </>
  );
}

/** One of the three texts: the whole card is the button, so the focus brings all of it on the screen. */
export function Choice({
  id,
  name,
  note,
  title,
  text,
  children,
  onPress,
}: {
  id: string;
  name: string;
  note?: string;
  title?: string;
  text: string;
  children?: ReactNode;
  onPress: () => void;
}) {
  return (
    <FocusButton
      focusKey={id}
      data-testid={id}
      className={mstyles.choice}
      aria-label={name}
      aria-describedby={`${id}-text`}
      onPress={() => {
        if (!gameStore.getState().busy) onPress();
      }}
    >
      <span className={mstyles.choiceHead}>
        <strong>{name}</strong>
        {note && <span className={mstyles.risk}>{note}</span>}
      </span>
      <span id={`${id}-text`}>
        {title && <strong className={cstyles.name}>{title}</strong>}
        {text}
      </span>
      {children}
    </FocusButton>
  );
}
