import { useTranslation } from 'react-i18next';
import type { GiveTo } from '@/data/schemas/purseBalance';
import type { PurseView } from '@/sim/economy/purseViews';
import type { BookView } from '@/sim/economy/views';
import { FocusButton } from '../../components/FocusButton';
import { OwnMoney } from '../../components/Money';
import { formatCurrency, formatList, formatSeason, formatShortMonth } from '../../format';
import type { Topic } from '../../guide/rules';
import { FactWord } from '../../guide/Words';
import { useSimQuery } from '../../sim/useSimQuery';
import { gameStore, useGameActions, useGameStore } from '../../store/gameStore';
import { BookTable } from '../economy/BookTable';
import { QueryView } from '../football/common';
import { fundNotes } from '../justice/logic';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import styles from '../screens.module.css';
import cstyles from '../career/career.module.css';
import vstyles from '../curva/curva.module.css';
import estyles from '../economy/economy.module.css';

const TARGETS: readonly GiveTo[] = ['treasury', 'legalFund'];
const GIVE_NOTE_ID = 'purse-give-note';

function Summary({ purse }: { purse: PurseView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const euro = (n: number) => formatCurrency(n, language);
  const signed = (n: number) => `${n > 0 ? '+' : ''}${euro(n)}`;
  const { net } = purse.months;
  const facts: [string, Topic, string, string][] = [
    ['month', 'word.economy.thisMonth', t('economyUi.thisMonth'), signed(net.at(-1) ?? 0)],
    ['season', 'word.economy.thisSeason', t('economyUi.thisSeason'), signed(net.reduce((a, b) => a + b, 0))],
    ['salary', 'word.purse.salary', t('purseUi.salary'), euro(purse.salary)],
    ['living', 'word.purse.living', t('purseUi.living'), euro(purse.living)],
  ];
  return (
    <div className={styles.panel}>
      <dl className={`${cstyles.stats} ${estyles.summary}`}>
        <div>
          <dt><FactWord topic="word.top.money" label={t('purseUi.pocket')} /></dt>
          <dd>
            <OwnMoney testId="purse-pocket" />
          </dd>
        </div>
        {facts.map(([id, topic, label, value]) => (
          <div key={id}>
            <dt>
              <FactWord topic={topic} label={label} />
            </dt>
            <dd data-testid={`purse-${id}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Out of his pocket, to the cash or to the legal fund of his group. */
function Give({ give }: { give: PurseView['give'] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const euro = (n: number) => formatCurrency(n, language);
  const notes = fundNotes(give.steps.map(({ amount, blockedKey }) => ({ amount, blockKey: blockedKey })));
  return (
    <section className={styles.panel} aria-labelledby="purse-give-title" data-testid="purse-give">
      <h2 id="purse-give-title"><FactWord topic="word.profile.give" label={t('purseUi.giveTitle')} /></h2>
      {give.groupName === null ? (
        <p className={styles.dim}>{t('purseUi.giveNoGroup')}</p>
      ) : (
        <>
          <p className={styles.dim}>{t('purseUi.giveHint', { amount: euro(give.monthMax) })}</p>
          <p data-testid="purse-give-left">{t('purseUi.giveLeft', { amount: euro(give.left) })}</p>
          <ul className={styles.list}>
            {TARGETS.map((to) => (
              <li key={to} className={styles.row} data-testid={`give-${to}`}>
                <div className={vstyles.text}>
                  <strong className={vstyles.name}>{t(`purseUi.to.${to}`)}</strong>
                  <p className={vstyles.sub}>{t(`purseUi.toHint.${to}`)}</p>
                </div>
                <div className={styles.actions}>
                  {give.steps.map(({ amount, blockedKey }) => (
                    <FocusButton
                      key={amount}
                      focusKey={`give-${to}-${amount}`}
                      aria-label={t(`purseUi.give.${to}`, { amount: euro(amount) })}
                      aria-disabled={blockedKey !== null}
                      aria-describedby={blockedKey !== null ? GIVE_NOTE_ID : undefined}
                      onPress={() => {
                        if (blockedKey === null && !gameStore.getState().busy) void actions.dispatch({ type: 'giveToGroup', to, amount });
                      }}
                    >
                      {euro(amount)}
                    </FocusButton>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {notes.length > 0 && (
            <div id={GIVE_NOTE_ID} className={vstyles.sub}>
              {notes.map(({ key, amounts }) => (
                <p key={key}>
                  {amounts.length > 0 && `${formatList(amounts.map(euro), language)}: `}
                  {t(key)}
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function OddJobs({ jobs }: { jobs: PurseView['jobs'] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  return (
    <section className={styles.panel} aria-labelledby="purse-jobs-title" data-testid="purse-jobs">
      <h2 id="purse-jobs-title"><FactWord topic="word.profile.jobs" label={t('purseUi.jobsTitle')} /></h2>
      <p className={styles.dim}>{t('purseUi.jobsHint')}</p>
      <p data-testid="purse-jobs-left">{t('purseUi.jobsLeft', { count: jobs.left })}</p>
      {jobs.restsUntil && <p className={vstyles.sub}>{t('purseUi.jobsRest', { date: jobs.restsUntil })}</p>}
      <ul className={styles.list}>
        {jobs.going.map(({ id, min, max, costs, blockedKey }) => (
          <ActionRow
            key={id}
            id={`job-${id}`}
            name={t(`purseUi.job.${id}.name`)}
            label={t('purseUi.jobDo')}
            blockedKey={blockedKey}
            onPress={() => void actions.dispatch({ type: 'takeOddJob', jobId: id })}
          >
            <p className={vstyles.sub}>{t(`purseUi.job.${id}.text`)}</p>
            <p className={vstyles.small}>
              {t('purseUi.jobPay', { min, max })}
              {costs.length > 0 && ` ${t('purseUi.jobCosts', { list: formatList(costs.map((c) => t(`purseUi.cost.${c}`)), language) })}`}
            </p>
          </ActionRow>
        ))}
      </ul>
    </section>
  );
}

function Register({ book, id, season }: { book: BookView; id: 'months' | 'seasons'; season: number }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const title = t(`economyUi.${id}Title`, { season: formatSeason(season) });
  return (
    <section className={styles.panel} aria-labelledby={`purse-${id}-title`}>
      <h2 id={`purse-${id}-title`}>
        <FactWord topic={`word.profile.${id}`} label={title} />
      </h2>
      {id === 'months' && <p className={styles.dim}>{t('purseUi.opening', { amount: formatCurrency(book.opening, language) })}</p>}
      {book.rows.length === 0 ? (
        <p className={styles.dim}>{t('economyUi.empty')}</p>
      ) : (
        <BookTable
          book={book}
          label={title}
          heading={(p) => (id === 'seasons' ? formatSeason(Number(p)) : formatShortMonth(Number(p.slice(5, 7)), language))}
          kindLabel={(kind) => t(`purseUi.kind.${kind}`)}
          kindTopic={(kind) => `word.purse.${kind}`}
          closingLabel={t('purseUi.closing')}
          total={id === 'months'}
          testId={`purse-book-${id}`}
        />
      )}
    </section>
  );
}

/** The protagonist's own money (sez. 9.3): what he has, what he can do with it, where it has come from and gone. */
export function MoneyTab() {
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getPurse(), [snapshot]);
  const purse = q.data;
  return (
    <QueryView loading={q.loading} errorKey={q.errorKey} hasData={purse !== null} retry={q.retry}>
      {purse && (
        <>
          <Summary purse={purse} />
          <Register book={purse.months} id="months" season={purse.season} />
          <Give give={purse.give} />
          <OddJobs jobs={purse.jobs} />
          <Register book={purse.seasons} id="seasons" season={purse.season} />
        </>
      )}
    </QueryView>
  );
}
