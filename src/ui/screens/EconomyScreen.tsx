import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GroupBooks } from '@/sim/economy/views';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import { Enter } from '../components/Enter';
import { GroupCash, LegalFund } from '../components/Money';
import { formatCurrency, formatMonth, formatSeason, formatShortMonth } from '../format';
import type { Topic } from '../guide/rules';
import { FactWord, ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { useGameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import { AccountsPanel } from './economy/AccountsPanel';
import { DealingsPanel } from './economy/DealingsPanel';
import { BookTable } from './economy/BookTable';
import { MerchPanel } from './economy/MerchPanel';
import { QueryView } from './football/common';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';
import estyles from './economy/economy.module.css';
import mstyles from './media/media.module.css';

const TABS = ['months', 'seasons', 'forecast', 'accounts', 'merch', 'legal'] as const;
type Tab = (typeof TABS)[number];
type BookTab = Exclude<Tab, 'merch' | 'accounts'>;
const TAB_TOPIC = {
  months: 'word.group.movements',
  seasons: 'word.group.movements',
  forecast: 'word.economy.expected',
  accounts: 'word.economy.accounts',
  merch: 'word.economy.merch',
  legal: 'word.economy.legalFund',
} as const;

const monthNumber = (period: string): number => Number(period.slice(5, 7));

function openFund(): void {
  uiStore.setState((s) => ({ justice: { ...s.justice, tab: 'group' } }));
  uiStore.getState().setScreen('justice');
}

function Summary({ books }: { books: GroupBooks }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { months, expected } = books;
  const signed = (n: number) => `${n > 0 ? '+' : ''}${formatCurrency(n, language)}`;
  const facts: [string, Topic, string, string][] = [
    ['month', 'word.economy.thisMonth', t('economyUi.thisMonth'), signed(months.net.at(-1) ?? 0)],
    ['season', 'word.economy.thisSeason', t('economyUi.thisSeason'), signed(months.net.reduce((a, b) => a + b, 0))],
    [
      'expected',
      'word.economy.expected',
      t('economyUi.expected', { month: formatMonth(monthNumber(expected.month), language) }),
      formatCurrency(expected.cash, language),
    ],
  ];
  return (
    <div className={styles.panel}>
      <dl className={`${cstyles.stats} ${estyles.summary}`}>
        <div>
          <dt><FactWord topic="stat.treasury" label={t('groupUi.treasury')} /></dt>
          <dd>
            <GroupCash testId="economy-cash" />
          </dd>
        </div>
        <div>
          <dt><FactWord topic="stat.legalFund" label={t('groupUi.legalFund')} /></dt>
          <dd>
            <LegalFund group={books.groupName} value={books.legalFund} testId="economy-legal-fund" />
          </dd>
        </div>
        {facts.map(([id, topic, label, value]) => (
          <div key={id}>
            <dt>
              <FactWord topic={topic} label={label} />
            </dt>
            <dd data-testid={`economy-${id}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Book({ books, tab }: { books: GroupBooks; tab: BookTab }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const book = books[tab];
  const season = formatSeason(books.season);
  const title = t(`economyUi.${tab}Title`, { season });
  const ofSeason = tab === 'months' || tab === 'legal';
  return (
    <section className={styles.panel} aria-labelledby="economy-book-title">
      <h2 id="economy-book-title">
        <FactWord topic={TAB_TOPIC[tab]} label={title} />
      </h2>
      {ofSeason && (
        <p className={styles.dim}>
          {t(books.newborn ? 'economyUi.openingBorn' : 'economyUi.opening', { amount: formatCurrency(book.opening, language) })}
        </p>
      )}
      {book.rows.length === 0 ? (
        <p className={styles.dim}>{t('economyUi.empty')}</p>
      ) : (
        <BookTable
          book={book}
          label={title}
          heading={(p) =>
            tab === 'seasons' ? formatSeason(Number(p)) : formatShortMonth(monthNumber(p), language)
          }
          kindLabel={(kind) => t(tab === 'legal' ? `economyUi.fund.${kind}` : `groupUi.finance.${kind}`)}
          kindTopic={(kind) => (tab === 'legal' ? `word.fund.${kind}` : `word.finance.${kind}`)}
          total={ofSeason}
          inAndOut={tab !== 'legal'}
          testId={`book-${tab}`}
        />
      )}
      {tab === 'seasons' && <p className={styles.dim}>{t('economyUi.seasonsNote')}</p>}
      {tab === 'forecast' && books.pastCalendar && <p>{t('economyUi.forecastBeyond')}</p>}
      {tab === 'forecast' && <p className={styles.dim}>{t('economyUi.forecastNote')}</p>}
      {tab === 'legal' && (
        <>
          <p className={styles.dim}>
            {t('economyUi.legalNote', { amount: formatCurrency(books.legalShare, language) })}
          </p>
          {books.canFund && (
            <div className={styles.actions}>
              <FocusButton focusKey="economy-fund" onPress={openFund}>
                {t('economyUi.openJustice')}
              </FocusButton>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Economy (sez. 21): months, seasons and forecast of the group cash, the accounts and who keeps them, merchandise, collections and parties, legal fund. */
export function EconomyScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const [tab, setTab] = useState<Tab>('months');
  const q = useSimQuery((c) => c.getEconomy(), [snapshot]);
  const books = q.data?.books;
  return (
    <section className={styles.screen} aria-labelledby="economy-title">
      <div className={mstyles.header}>
        <h1 id="economy-title"><ScreenWord screen="economy" label={t('economyUi.title')} /></h1>
        <OptionGroup<Tab>
          label={t('economyUi.tabs')}
          value={tab}
          onChange={setTab}
          options={TABS.map((value) => ({ value, label: t(`economyUi.tab.${value}`), topic: TAB_TOPIC[value] }))}
        />
      </div>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={q.data !== null} retry={q.retry}>
        {books ? (
          <>
            <Summary books={books} />
            <Enter key={tab}>
              {tab !== 'merch' && tab !== 'accounts' && <Book books={books} tab={tab} />}
              {tab === 'merch' && q.data?.merch && <MerchPanel merch={q.data.merch} />}
              {tab === 'accounts' && q.data?.accounts && (
                <>
                  <AccountsPanel accounts={q.data.accounts} />
                  <DealingsPanel dealings={q.data.dealings} />
                </>
              )}
            </Enter>
          </>
        ) : (
          <p className={styles.notice}>{t('economyUi.noGroup')}</p>
        )}
      </QueryView>
    </section>
  );
}
