import { useTranslation } from 'react-i18next';
import type { AccountsView } from '@/sim/economy/accountsViews';
import { FocusButton } from '../../components/FocusButton';
import { FocusStop } from '../../components/FocusStop';
import { formatCurrency } from '../../format';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import styles from '../screens.module.css';
import vstyles from '../curva/curva.module.css';

/** The protagonist has the cash box: what he can take, what he can put back. */
function OwnCashBox({ view, own }: { view: AccountsView; own: NonNullable<AccountsView['own']> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const kept = useKeptFocus(view, own.steps.map(({ amount }) => `take-${amount}`));
  const euro = (amount: number) => formatCurrency(amount, language);
  return (
    <section {...kept} className={styles.panel} aria-labelledby="cashbox-title" data-testid="cashbox-panel">
      <h2 id="cashbox-title">
        <FactWord topic="word.economy.own" label={t('accountsUi.ownTitle')} />
      </h2>
      <p className={styles.dim}>{t('accountsUi.ownHint')}</p>
      <p data-testid="cashbox-taken">{own.taken > 0 ? t('accountsUi.taken', { amount: euro(own.taken) }) : t('accountsUi.takenNone')}</p>
      <ul className={styles.list}>
        {own.steps.map(({ amount, blockedKey }) => (
          <ActionRow
            key={amount}
            id={`take-${amount}`}
            name={t('accountsUi.take', { amount: euro(amount) })}
            label={t('accountsUi.takeDo')}
            blockedKey={blockedKey}
            onPress={() => void actions.dispatch({ type: 'takeCash', amount })}
          >
            {own.restsUntil && <p className={vstyles.small}>{t('accountsUi.rests', { date: own.restsUntil })}</p>}
          </ActionRow>
        ))}
        {own.taken > 0 && (
          <ActionRow
            id="return-cash"
            name={t('accountsUi.return', { amount: euro(own.taken) })}
            label={t('accountsUi.returnDo')}
            blockedKey={own.returnBlockedKey}
            onPress={() => void actions.dispatch({ type: 'returnCash' })}
          >
            <p className={vstyles.sub}>{t('accountsUi.returnHint')}</p>
          </ActionRow>
        )}
      </ul>
    </section>
  );
}

/** The accounts of the group (sez. 21): what the books say, the last check, who gives money back. */
export function AccountsPanel({ accounts }: { accounts: AccountsView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const { treasurer, lastCheck, dueOn, access, repaying, own } = accounts;
  const kept = useKeptFocus(accounts, ['check-accounts']);
  const euro = (amount: number) => formatCurrency(amount, language);
  const clues: [string, string][] = [
    ['receipts', t('accountsUi.receipts', { months: accounts.months, amount: euro(accounts.noReceipt), spent: euro(accounts.spent) })],
    ['voices', t(`accountsUi.voices.${accounts.voices}`)],
    [
      'last',
      lastCheck
        ? t(`accountsUi.last.${lastCheck.outcome}`, { date: lastCheck.on, amount: euro(lastCheck.noReceipt) })
        : t('accountsUi.last.none'),
    ],
  ];
  return (
    <>
      <section {...kept} className={styles.panel} aria-labelledby="accounts-title" data-testid="accounts-panel">
        <h2 id="accounts-title">
          <FactWord topic="word.economy.accounts" label={t('accountsUi.title')} />
        </h2>
        <p className={styles.dim}>{t('accountsUi.hint')}</p>
        {(own || !treasurer) && <p data-testid="accounts-treasurer">{t(own ? 'accountsUi.ownTreasurer' : 'accountsUi.noTreasurer')}</p>}
        <ul className={styles.list}>
          {!own && treasurer && (
            <li data-testid="accounts-treasurer">
              <FocusButton variant="nav" focusKey="accounts-treasurer" onPress={() => uiStore.getState().openMember(treasurer.id)}>
                {t('accountsUi.treasurer', { name: treasurer.name })}
              </FocusButton>
            </li>
          )}
          {clues.map(([id, text]) => (
            <FocusStop key={id} focusKey={`accounts-${id}`} className={vstyles.item} data-testid={`accounts-${id}`}>
              {text}
            </FocusStop>
          ))}
          {repaying.map(({ id, name, left }) => (
            <FocusStop key={id} focusKey={`accounts-debt-${id}`} className={vstyles.item} data-testid="accounts-debt">
              {t('accountsUi.repaying', { name, amount: euro(left) })}
            </FocusStop>
          ))}
          {access === 'checker' && (
            <ActionRow
              id="check-accounts"
              name={t('accountsUi.check')}
              label={t('accountsUi.checkDo')}
              blockedKey={accounts.blockedKey}
              onPress={() => void actions.dispatch({ type: 'checkAccounts' })}
            >
              <p className={vstyles.sub}>{dueOn ? t('accountsUi.checkOpen', { date: dueOn }) : t('accountsUi.checkHint')}</p>
            </ActionRow>
          )}
        </ul>
        {access !== 'checker' && <p className={styles.dim}>{t(dueOn ? 'accountsUi.checkOpen' : 'accountsUi.notMine', { date: dueOn ?? '' })}</p>}
      </section>
      {own && <OwnCashBox view={accounts} own={own} />}
    </>
  );
}
