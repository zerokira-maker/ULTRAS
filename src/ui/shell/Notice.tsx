import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { PRESENTATION } from '@/data/presentation';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { uiStore } from '../uiStore';
import type { NoticeView } from './logic';
import styles from './shell.module.css';

/** New messages, in a corner: it never takes the focus, and goes away by itself unless somebody is on it. */
export function Notice({ notice, onHide }: { notice: NoticeView; onHide: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const { message, count } = notice;
  const hide = useRef(onHide);
  hide.current = onHide;
  useEffect(() => {
    if (held) return;
    const id = window.setTimeout(() => hide.current(), PRESENTATION.interface.notice.seconds * 1000);
    return () => window.clearTimeout(id);
  }, [held, notice]);
  return (
    <div
      ref={ref}
      className={styles.notice}
      data-testid="notice"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(ref.current?.contains(document.activeElement) === true)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <FocusRegion focusKey="notice" className={styles.noticeRow}>
        <div className={styles.noticeText}>
          <span className={styles.small}>{count > 1 ? t('shell.newMessages', { count }) : t('shell.newMessage')}</span>
          <strong>{t(message.titleKey, message.params)}</strong>
        </div>
        <FocusButton focusKey="notice-open" onPress={() => uiStore.getState().openMessage(message.id)}>
          {t('shell.open')}
        </FocusButton>
        <FocusButton
          focusKey="notice-hide"
          onPress={() => {
            onHide();
            void setFocus('content');
          }}
        >
          {t('common.dismiss')}
        </FocusButton>
      </FocusRegion>
    </div>
  );
}
