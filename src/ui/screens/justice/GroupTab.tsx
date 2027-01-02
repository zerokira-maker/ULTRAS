import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { JusticeView, SecurityView } from '@/sim/law/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { FocusRegion } from '../../components/FocusRegion';
import { FocusStop } from '../../components/FocusStop';
import { GroupCash, LegalFund } from '../../components/Money';
import { formatCurrency, formatList } from '../../format';
import { FactWord } from '../../guide/Words';
import { gameStore, useGameActions } from '../../store/gameStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { Tag } from '../media/Parts';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import { BANNED_INFO_KEY, Banned } from './Banned';
import { SUSPICION_MARK, fundNotes, showsBanned, whenKey } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import sstyles from '../society/society.module.css';
import jstyles from './justice.module.css';

const SUSPICION_KEY = 'security-suspicion';
const CHECK_KEY = 'security-check';
const FUND_NOTE_ID = 'fund-blocked';
const fundKey = (amount: number) => `fund-${amount}`;
const TONE = { none: 'uncertain', some: 'uncertain', strong: 'bad' } as const;

/** What makes one think that somebody talks, and what can be done about it. Never a proof. */
function Security({ security }: { security: SecurityView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const [confirming, setConfirming] = useState(false);
  const kept = useKeptFocus(security, [CHECK_KEY]);
  const { suspicion, check, blockKey, days, fed } = security;
  return (
    <>
      <section
        {...kept}
        className={styles.panel}
        aria-labelledby="justice-security-title"
        data-testid="justice-security"
      >
        <h2 id="justice-security-title">
          <FactWord topic="word.justice.leaks" label={t('justiceUi.security.title')} />
        </h2>
        <ul className={styles.list}>
          <FocusStop focusKey={SUSPICION_KEY} className={sstyles.info} data-testid={SUSPICION_KEY}>
            <p>
              {t('justiceUi.security.suspicion')}:{' '}
              <Tag
                mark={SUSPICION_MARK[suspicion]}
                label={t(`justiceUi.security.level.${suspicion}`)}
                className={jstyles[TONE[suspicion]] ?? ''}
              />
            </p>
            <p>{t(`justiceUi.security.meaning.${suspicion}`)}</p>
          </FocusStop>
          {fed && (
            <FocusStop className={sstyles.info} data-testid="security-fed">
              <p>{t('justiceUi.security.fed', { name: fed.name, date: fed.until })}</p>
            </FocusStop>
          )}
          {check ? (
            // Same focus key as the button: the focus stays here after the start.
            <FocusStop focusKey={CHECK_KEY} className={cstyles.item} data-testid={CHECK_KEY}>
              <strong className={cstyles.name}>{t('justiceUi.security.checkOn')}</strong>
              <p className={cstyles.small}>
                {t('justiceUi.security.checkDue', { date: check.dueOn })} (
                {t(`justiceUi.when.${whenKey(check.daysLeft)}`, { days: check.daysLeft })})
              </p>
            </FocusStop>
          ) : (
            <ActionRow
              id={CHECK_KEY}
              name={t('justiceUi.security.checkName')}
              label={t('justiceUi.security.checkButton')}
              blockedKey={blockKey}
              onPress={() => setConfirming(true)}
            >
              <p className={cstyles.sub}>{t('justiceUi.security.checkHint', { days })}</p>
            </ActionRow>
          )}
        </ul>
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {confirming && (
        <ConfirmDialog
          title={t('justiceUi.security.checkName')}
          body={t('justiceUi.security.confirm', { days })}
          onConfirm={() => {
            setConfirming(false);
            void actions.dispatch({ type: 'startInnerCheck' });
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}

/** Small steps and nothing lost: no confirmation. */
function Fund({
  steps,
  group,
}: {
  steps: NonNullable<JusticeView['fund']>;
  group: JusticeView['group'];
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const money = (n: number) => formatCurrency(n, language);
  const notes = fundNotes(steps);
  return (
    <section className={styles.panel} aria-labelledby="justice-fund-title" data-testid="justice-fund">
      <h2 id="justice-fund-title">
        <FactWord topic="stat.legalFund" label={t('justiceUi.fund.title')} />
      </h2>
      {group && (
        <div className={jstyles.sums} role="status">
          <p>
            <span className={cstyles.sub}>{t('justiceUi.fund.legal')}</span>
            <strong className={styles.big}>
              <LegalFund group={group.name} value={group.legalFund} testId="fund-legal" count={false} />
            </strong>
          </p>
          <p>
            <span className={cstyles.sub}>{t('justiceUi.fund.treasury')}</span>
            <strong className={styles.big}>
              <GroupCash testId="fund-treasury" count={false} />
            </strong>
          </p>
        </div>
      )}
      <p className={cstyles.small}>{t('justiceUi.fund.move')}</p>
      <div className={styles.actions}>
        {steps.map(({ amount, blockKey }) => (
          <FocusButton
            key={amount}
            focusKey={fundKey(amount)}
            data-testid={fundKey(amount)}
            aria-label={t('justiceUi.fund.moveSum', { amount: money(amount) })}
            aria-disabled={blockKey !== null}
            aria-describedby={blockKey !== null ? FUND_NOTE_ID : undefined}
            onPress={() => {
              if (blockKey === null && !gameStore.getState().busy)
                void actions.dispatch({ type: 'moveToLegalFund', amount });
            }}
          >
            {money(amount)}
          </FocusButton>
        ))}
      </div>
      {notes.length > 0 && (
        <div id={FUND_NOTE_ID} className={cstyles.sub}>
          {notes.map(({ key, amounts }) => (
            <p key={key}>
              {amounts.length > 0 && `${formatList(amounts.map(money), language)}: `}
              {t(key)}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

/** What is up to who judges in the group, to the treasurer for the money, and the members with a DASPO. */
export function GroupTab({ view }: { view: JusticeView }) {
  const { security, fund, group, banned } = view;
  const first = security ? SUSPICION_KEY : fund?.[0] ? fundKey(fund[0].amount) : showsBanned(banned) ? BANNED_INFO_KEY : null;
  return (
    <FocusRegion
      focusKey="justice-group-tab"
      className={jstyles.group}
      {...(first ? { preferredChildFocusKey: first } : {})}
    >
      {security && <Security security={security} />}
      {fund && <Fund steps={fund} group={group} />}
      {showsBanned(banned) && (
        <div className={jstyles.wide}>
          <Banned view={banned} />
        </div>
      )}
    </FocusRegion>
  );
}
