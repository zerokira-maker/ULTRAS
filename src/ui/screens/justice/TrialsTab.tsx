import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import justiceBalance from '@/data/balance/justice.json';
import type { Lawyer } from '@/data/schemas/justiceBalance';
import type { JusticeView, LawyerOption, TrialView } from '@/sim/law/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { FocusRegion } from '../../components/FocusRegion';
import { formatCurrency } from '../../format';
import { FactWord } from '../../guide/Words';
import { gameStore, useGameActions } from '../../store/gameStore';
import { uiStore, useUiStore } from '../../uiStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import { ClosedTrials, Record } from './History';
import { Cap, OutlookTag } from './Parts';
import {
  isWaiting,
  lawyerCards,
  lawyerFocusKey,
  lawyersBlock,
  payerOf,
  pickTrial,
  sortTrials,
  trialFocusKey,
  whenKey,
  type LawyerCard,
} from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import gstyles from '../group/group.module.css';
import mstyles from '../media/media.module.css';
import jstyles from './justice.module.css';

const SHARED_REASON_ID = 'lawyers-shared-blocked';
const choose = (trialId: string) =>
  uiStore.setState((s) => ({ justice: { ...s.justice, trialId } }));

function useNextDate() {
  const { t } = useTranslation();
  return ({ stage, nextOn, daysLeft }: TrialView) =>
    `${t(`justiceUi.next.${stage}`, { date: nextOn })} (${t(`justiceUi.when.${whenKey(daysLeft)}`, { days: daysLeft })})`;
}

/** Every open trial in full; the one pressed shows its lawyers beside. */
function OpenTrials({ trials, selected }: { trials: readonly TrialView[]; selected: TrialView }) {
  const { t } = useTranslation();
  const nextDate = useNextDate();
  return (
    <div
      className={jstyles.picks}
      role="radiogroup"
      aria-labelledby="justice-trials-title"
      data-testid="justice-trials"
    >
      {trials.map((x) => (
        <FocusButton
          key={x.id}
          focusKey={trialFocusKey(x.id)}
          data-testid={trialFocusKey(x.id)}
          role="radio"
          className={jstyles.pick}
          aria-checked={x === selected}
          selected={x === selected}
          onPress={() => choose(x.id)}
        >
          <span>
            <strong>{x.name}</strong>{' '}
            {x.own && <span className={gstyles.badge}>{t('justiceUi.you')}</span>}
          </span>
          <Cap>{t(`justiceUi.charge.${x.charge}`)}</Cap>
          <span className={cstyles.small}>{nextDate(x)}</span>
          <span className={cstyles.small}>
            <Cap>{t(`justiceUi.lawyer.${x.lawyer}`)}</Cap>
            {isWaiting(x) && (
              <>
                {' '}
                · <strong>{t('justiceUi.trials.waiting')}</strong>
              </>
            )}
          </span>
          <span className={jstyles.tags}>
            <OutlookTag outlook={x.outlook} />
          </span>
        </FocusButton>
      ))}
    </div>
  );
}

function usePayment(own: boolean) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (option: LawyerOption) =>
    t(`justiceUi.pay.${payerOf(option, own)}`, {
      fund: formatCurrency(option.fromFund, language),
      rest: formatCurrency(option.fromRest, language),
    });
}

/** The whole card is the button. A blocked one keeps the focus and says why. */
function LawyerButton({
  card: { option, kind },
  own,
  sharedReason,
  onPress,
}: {
  card: LawyerCard;
  own: boolean;
  /** The reason is already said above the cards. */
  sharedReason: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const payment = usePayment(own);
  const id = lawyerFocusKey(option.lawyer);
  const blocked = kind !== 'current' && option.blockKey !== null;
  const shared = sharedReason && kind === 'better';
  return (
    <FocusButton
      focusKey={id}
      data-testid={id}
      className={mstyles.choice}
      selected={kind === 'current'}
      aria-pressed={kind === 'current'}
      aria-disabled={blocked}
      aria-describedby={blocked && shared ? SHARED_REASON_ID : undefined}
      onPress={() => {
        if (kind !== 'current' && !blocked && !gameStore.getState().busy) onPress();
      }}
    >
      <strong className={cstyles.name}>{t(`justiceUi.lawyer.${option.lawyer}`)}</strong>
      {kind === 'current' && <span>{t('justiceUi.trials.current')}</span>}
      {kind === 'better' && (
        <span>
          <span className={jstyles.price}>{formatCurrency(option.cost, language)}</span>
          <span className={cstyles.sub}>{payment(option)}</span>
        </span>
      )}
      <span className={jstyles.tags}>
        <OutlookTag outlook={option.outlook} />
      </span>
      {option.blockKey !== null && blocked && !shared && (
        <span className={mstyles.pickNote}>{t(option.blockKey)}</span>
      )}
    </FocusButton>
  );
}

function Lawyers({ trial, onAsk }: { trial: TrialView; onAsk: (lawyer: Lawyer) => void }) {
  const { t } = useTranslation();
  const nextDate = useNextDate();
  const block = lawyersBlock(trial.options);
  return (
    <section
      className={styles.panel}
      aria-labelledby="justice-lawyers-title"
      data-testid="justice-lawyers"
    >
      <h2 id="justice-lawyers-title">
        <FactWord topic="word.justice.lawyer" label={t('justiceUi.trials.lawyerOf', { name: trial.name })} />
      </h2>
      <p className={cstyles.small}>
        <Cap>{t(`justiceUi.charge.${trial.charge}`)}</Cap> · {nextDate(trial)}
      </p>
      {trial.decides ? (
        <>
          <p id={SHARED_REASON_ID} className={block ? styles.notice : cstyles.sub}>
            {block
              ? t(block)
              : t('justiceUi.trials.until', { days: justiceBalance.lawyers.prepareDays })}
          </p>
          <div className={jstyles.lawyers}>
            {lawyerCards(trial.options).map((c) => (
              <LawyerButton
                key={c.option.lawyer}
                card={c}
                own={trial.own}
                sharedReason={block !== null}
                onPress={() => onAsk(c.option.lawyer)}
              />
            ))}
          </div>
        </>
      ) : (
        <>
          <p>
            <Cap>{t(`justiceUi.lawyer.${trial.lawyer}`)}</Cap>
          </p>
          <p className={styles.notice} data-testid="justice-lawyers-who">
            {t('justiceUi.trials.notYours')}
          </p>
        </>
      )}
    </section>
  );
}

function ConfirmLawyer({
  trial,
  option,
  onClose,
}: {
  trial: TrialView;
  option: LawyerOption;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const payment = usePayment(trial.own);
  return (
    <ConfirmDialog
      title={t('justiceUi.trials.confirmTitle', { lawyer: t(`justiceUi.lawyer.${option.lawyer}`) })}
      body={t('justiceUi.trials.confirm', {
        name: trial.name,
        cost: formatCurrency(option.cost, language),
        payment: payment(option),
      })}
      onConfirm={() => {
        onClose();
        // It no longer waits for a lawyer: without this the next one that does would take its place.
        choose(trial.id);
        void actions.dispatch({ type: 'chooseLawyer', trialId: trial.id, lawyer: option.lawyer });
      }}
      onCancel={onClose}
    />
  );
}

/** Open trials with their lawyers, then what has been decided so far. */
export function TrialsTab({ view }: { view: JusticeView }) {
  const { t } = useTranslation();
  const chosenId = useUiStore((s) => s.justice.trialId);
  const trials = sortTrials(view.trials);
  const trial = pickTrial(trials, chosenId);
  const [confirming, setConfirming] = useState<Lawyer | null>(null);
  const asked = trial?.options.find((o) => o.lawyer === confirming);
  const kept = useKeptFocus(view, trial ? [trialFocusKey(trial.id)] : []);
  return (
    <FocusRegion
      focusKey="justice-trials-tab"
      className={cstyles.column}
      {...(trial ? { preferredChildFocusKey: trialFocusKey(trial.id) } : {})}
    >
      <section {...kept} className={jstyles.open} aria-labelledby="justice-trials-title">
        <h2 id="justice-trials-title">
          <FactWord topic="word.justice.trials" label={t('justiceUi.trials.title')} />
        </h2>
        {trial ? (
          <div className={jstyles.trials}>
            <OpenTrials trials={trials} selected={trial} />
            <Lawyers trial={trial} onAsk={setConfirming} />
          </div>
        ) : (
          <p className={styles.dim}>{t('justiceUi.trials.none')}</p>
        )}
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {trial && asked && (
        <ConfirmLawyer trial={trial} option={asked} onClose={() => setConfirming(null)} />
      )}
      <ClosedTrials trials={view.closedTrials} />
      <Record record={view.protagonist.record} />
    </FocusRegion>
  );
}
