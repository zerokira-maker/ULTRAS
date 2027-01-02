import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DealingsView } from '@/sim/economy/dealingsCommands';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusStop } from '../../components/FocusStop';
import { formatCurrency } from '../../format';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import styles from '../screens.module.css';
import vstyles from '../curva/curva.module.css';

const LEAVE_KEY = 'dealings-leave';

/** Money from outside the curva: what is in force, how tied the group is, in words, and the way out. Always mounted: it gives the focus to the accounts when it has nothing left to show. */
export function DealingsPanel({ dealings }: { dealings: DealingsView | null }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const [asking, setAsking] = useState(false);
  const kept = useKeptFocus(dealings, [LEAVE_KEY, 'dealings-info', 'accounts-receipts']);
  if (!dealings) return null;
  const euro = (amount: number) => formatCurrency(amount, language);
  const { broker, deals, monthly, frozenUntil, tie, missing } = dealings;
  const costs = { cost: euro(dealings.exitCost), missing: euro(missing) };
  return (
    <>
      <section {...kept} className={styles.panel} aria-labelledby="dealings-title" data-testid="dealings-panel">
        <h2 id="dealings-title">
          <FactWord topic="word.economy.dealings" label={t('dealingsUi.title')} />
        </h2>
        <ul className={styles.list}>
          <FocusStop focusKey="dealings-info" className={vstyles.item} data-testid="dealings-info">
            <p>{t('dealingsUi.from', { broker, amount: euro(monthly) })}</p>
            {frozenUntil && <p>{t('dealingsUi.frozen', { date: frozenUntil })}</p>}
            {deals.map(({ kind, since }) => (
              <p key={kind} className={vstyles.sub}>
                {t('dealingsUi.deal', { kind: t(`dealingsUi.kind.${kind}`), since })}
              </p>
            ))}
            <p data-testid="dealings-tie">{t(`dealingsUi.tie.${tie}`)}</p>
          </FocusStop>
          <ActionRow id={LEAVE_KEY} name={t('dealingsUi.leave.name', { broker })} label={t('dealingsUi.leave.button')} blockedKey={dealings.leaveBlockedKey} onPress={() => setAsking(true)}>
            <p className={vstyles.sub}>{t('dealingsUi.leave.hint', costs)}</p>
            {missing > 0 && <p className={vstyles.sub}>{t('dealingsUi.leave.short', costs)}</p>}
          </ActionRow>
        </ul>
      </section>
      {asking && (
        <ConfirmDialog
          title={t('dealingsUi.leave.name', { broker })}
          body={t(`dealingsUi.leave.${missing > 0 ? 'confirmShort' : 'confirm'}`, costs)}
          onConfirm={() => {
            setAsking(false);
            void actions.dispatch({ type: 'leaveDealings' });
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  );
}
