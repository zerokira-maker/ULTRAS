import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { FocusButton } from '../components/FocusButton';
import { formatCurrency, formatDate, formatShortDate } from '../format';
import { DecisionPanel, TaskPanel } from './InboxActions';
import { OfferPanel, PROPOSAL_TITLE_KEY, SPLIT_OFFER_TITLE_KEY } from './group/Offers';
import { useLanguage } from './shared';
import styles from './screens.module.css';

export function InboxScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const inbox = useGameStore((s) => s.snapshot?.inbox ?? []);
  const blockedBy = useGameStore((s) => s.snapshot?.blockedBy ?? null);
  const requested = useUiStore((s) => s.openMessageId);
  const actions = useGameActions();
  const [selectedId, setSelectedId] = useState<string | null>(() => uiStore.getState().openMessageId);

  // Asked to show a specific message (from Home or a blocked Continue): consume the request.
  useEffect(() => {
    if (requested === null) return;
    setSelectedId(requested);
    uiStore.setState({ openMessageId: null });
  }, [requested]);

  // Open on the newest unread message (or the newest one).
  useEffect(() => {
    if (selectedId === null && inbox.length > 0) {
      setSelectedId((inbox.find((m) => !m.read) ?? inbox[0])?.id ?? null);
    }
  }, [inbox, selectedId]);

  const selected = inbox.find((m) => m.id === selectedId) ?? null;

  return (
    <section className={styles.screen} aria-labelledby="inbox-title">
      <h1 id="inbox-title">{t('inbox.title')}</h1>
      {inbox.length === 0 ? (
        <p className={styles.dim}>{t('inbox.empty')}</p>
      ) : (
        <div className={styles.split}>
          <ul className={styles.list}>
            {inbox.map((m) => (
              <li key={m.id}>
                <FocusButton
                  variant="nav"
                  selected={m.id === selectedId}
                  className={styles.msgButton}
                  aria-current={m.id === selectedId ? 'true' : undefined}
                  onPress={() => setSelectedId(m.id)}
                >
                  <span className={m.read ? undefined : styles.unread}>{t(m.titleKey, m.params)}</span>
                  <span className={styles.dim}>
                    {formatShortDate(m.date, language)} · {m.read ? t('inbox.readLabel') : t('inbox.unreadLabel')}
                    {m.important ? ` · ${t('inbox.important')}` : ''}
                  </span>
                </FocusButton>
              </li>
            ))}
          </ul>
          <article className={styles.panel} aria-live="polite">
            {selected ? (
              <>
                <h2>{t(selected.titleKey, selected.params)}</h2>
                <p className={styles.dim}>
                  {formatDate(selected.date, language)} · {t(`inbox.kind.${selected.kind}`)}
                </p>
                <p>{t(selected.bodyKey, selected.params)}</p>
                {selected.id === blockedBy && (
                  <p className={styles.notice} data-testid="decision-required">
                    {t('inbox.decisionRequired')}
                  </p>
                )}
                {selected.money && (
                  <p data-testid="message-money">
                    {(['group', 'personal'] as const)
                      .filter((k) => selected.money?.[k])
                      .map((k) => {
                        const n = selected.money?.[k] ?? 0;
                        return t(`inbox.money.${k}`, { amount: `${n > 0 ? '+' : ''}${formatCurrency(n, language)}` });
                      })
                      .join(' · ')}
                  </p>
                )}
                {selected.kind === 'decision' && <DecisionPanel message={selected} />}
                {selected.kind === 'task' && <TaskPanel message={selected} />}
                {(selected.titleKey === PROPOSAL_TITLE_KEY || selected.titleKey === SPLIT_OFFER_TITLE_KEY) && (
                  <OfferPanel message={selected} />
                )}
                <div className={styles.actions}>
                  <FocusButton
                    disabled={selected.read}
                    onPress={() => void actions.dispatch({ type: 'markMessageRead', messageId: selected.id })}
                  >
                    {t('inbox.markRead')}
                  </FocusButton>
                </div>
              </>
            ) : (
              <p className={styles.dim}>{t('inbox.select')}</p>
            )}
          </article>
        </div>
      )}
    </section>
  );
}
