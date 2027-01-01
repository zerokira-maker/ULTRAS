import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { Icon } from '../../art/icons';
import ui from '../../components/ui.module.css';
import styles from './answer.module.css';

/** The part just asked for: its answer takes the focus the button had, wherever in the screen it appears. */
let asked: string | null = null;
export const expectAnswer = (key: string): void => {
  asked = key;
};

/** What they told him when he offered: green when it is his job for this match, red when it is not. */
export function PartAnswer({ id, yes, who, line }: { id: string; yes: boolean; who: string | null; line: boolean }) {
  const { t } = useTranslation();
  const { ref, focused, focusSelf } = useFocusable<object, HTMLDivElement>({ focusKey: `answer-${id}` });
  useEffect(() => {
    if (asked !== id) return;
    asked = null;
    focusSelf();
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, [id, focusSelf, ref]);
  const params = { who: who ?? t('powers.leader') };
  const answer = yes ? 'granted' : 'refused';
  const short = yes && line;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="status"
      className={`${short ? styles.line : styles.answer} ${yes ? styles.yes : styles.no} ${focused ? (short ? styles.here : ui.focused) : ''}`}
      data-answer={answer}
    >
      {!short && <Icon name={yes ? 'check' : 'cross'} />}
      <div>
        <strong>{t(`powers.${answer}`, params)}</strong>
        {!short && <div>{t(`powers.${answer}Why`, params)}</div>}
      </div>
    </div>
  );
}
