import { useEffect } from 'react';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { Icon } from '../art/icons';
import ui from './ui.module.css';
import styles from './answer.module.css';

/** What was just asked for: its answer takes the focus the button had, wherever in the screen it appears. */
let asked: string | null = null;
export const expectAnswer = (key: string): void => {
  asked = key;
};

/** A yes or a no he was given, in the place of the button he asked with: green or red. */
export function Answer({ id, yes, title, text }: { id: string; yes: boolean; title: string; text: string }) {
  const { ref, focused, focusSelf } = useFocusable<object, HTMLDivElement>({ focusKey: `answer-${id}` });
  useEffect(() => {
    if (asked !== id) return;
    asked = null;
    focusSelf();
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, [id, focusSelf, ref]);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="status"
      className={`${styles.answer} ${yes ? styles.yes : styles.no} ${focused ? ui.focused : ''}`}
      data-answer={yes ? 'granted' : 'refused'}
    >
      <Icon name={yes ? 'check' : 'cross'} />
      <div>
        <strong>{title}</strong>
        <div>{text}</div>
      </div>
    </div>
  );
}
