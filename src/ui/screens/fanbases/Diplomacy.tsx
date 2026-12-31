import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { FanbasePairView, TieActionView } from '@/sim/rivals/views';
import type { TieAction } from '@/sim/rivals/types';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { formatDate, formatList } from '../../format';
import { FactWord } from '../../guide/Words';
import { whoCan } from '../../guide/rules';
import { gameStore, useGameActions } from '../../store/gameStore';
import { useLanguage } from '../shared';
import {
  sharedBlock,
  showsTie,
  tieCommand,
  tieConfirmKey,
  tieFactorKey,
  tieLabel,
  tiePendingKey,
  type TieLabel,
} from './logic';
import { rowFocusKey } from './PairTable';
import styles from '../screens.module.css';
import fstyles from './fanbases.module.css';

const SHARED_REASON_ID = 'tie-blocked';
const NOT_HIS = ['error.rivals.role', 'error.rivals.notMember'];

function Action({
  a,
  label,
  reasonAbove,
  onPress,
}: {
  a: TieActionView;
  label: TieLabel;
  /** The reason of the block is already said at the top of the section. */
  reasonAbove: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const names = (clubs: TieActionView['worsens']) =>
    formatList(
      clubs.map((c) => c.name),
      language,
    );
  const reasonId = reasonAbove ? SHARED_REASON_ID : `tie-blocked-${a.action}`;
  return (
    <div className={fstyles.tieAction} data-testid={`tie-${a.action}`}>
      <dl className={fstyles.moods}>
        <div>
          <dt><FactWord topic="word.fanbases.board" label={t('fanbasesUi.tie.board')} /></dt>
          <dd>{t(`fanbasesUi.tie.boardMood.${a.board}`)}</dd>
        </div>
        {a.answer && (
          <div>
            <dt><FactWord topic="word.fanbases.answer" label={t('fanbasesUi.tie.answer')} /></dt>
            <dd>{t(`fanbasesUi.tie.answerMood.${a.answer}`)}</dd>
          </div>
        )}
      </dl>
      {a.factors.length > 0 && (
        <>
          <p className={`${styles.dim} ${fstyles.small}`}>{t('fanbasesUi.tie.factorsTitle')}</p>
          <ul className={fstyles.reasons}>
            {a.factors.map((f) => (
              <li key={f.key}>{t(tieFactorKey(f), { clubs: names(f.clubs) })}</li>
            ))}
          </ul>
        </>
      )}
      {a.worsens.length > 0 && (
        <p className={fstyles.small}>{t('fanbasesUi.tie.worsens', { clubs: names(a.worsens) })}</p>
      )}
      {a.blockedKey && !reasonAbove && (
        <p id={reasonId} className={`${styles.dim} ${fstyles.small}`}>
          {t(a.blockedKey)}
        </p>
      )}
      {/* aria-disabled, not disabled: a controller scrolls by moving the focus, and without a stop
          here the reason stays below the screen. It also keeps the focus when the action gets blocked. */}
      <FocusButton
        variant={a.action === 'break' ? 'danger' : 'default'}
        className={fstyles.tieButton}
        aria-disabled={a.blockedKey !== null}
        aria-describedby={a.blockedKey ? reasonId : undefined}
        onPress={onPress}
      >
        {t(`fanbasesUi.tie.action.${label}`)}
      </FocusButton>
    </div>
  );
}

/** What our curva can do about a tie (twin, break), how it would go, and the motion in progress. */
export function Diplomacy({ pair, onAct }: { pair: FanbasePairView; onAct: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const [confirming, setConfirming] = useState<TieAction | null>(null);
  const section = useRef<HTMLElement>(null);
  /** The focus is on a button of the section. */
  const held = useRef(false);
  const { tie } = pair;

  // The focused button may be gone once the relation has changed: the focus goes back to the row.
  useEffect(() => {
    if (!held.current || section.current?.contains(document.activeElement)) return;
    held.current = false;
    // After the library has dropped the button, or it would move the focus once more by itself.
    window.setTimeout(() => void setFocus(rowFocusKey(pair.key)), 0);
  }, [tie, pair.key]);

  if (!showsTie(tie)) return null;
  // Up to others in the group: what they could do, not a row of buttons that are off.
  if (tie.pending === null && tie.actions.every((a) => a.blockedKey !== null && NOT_HIS.includes(a.blockedKey)))
    return (
      <section className={fstyles.tie} data-testid="fanbase-tie">
        <h2><FactWord topic="word.group.can" label={t('groupCan.title')} /></h2>
        <ul className={fstyles.reasons}>
          {tie.actions.map((a) => (
            <li key={a.action}>{t(`fanbasesUi.tie.action.${tieLabel(a.action, pair.type)}`)}</li>
          ))}
        </ul>
        <p className={`${styles.dim} ${fstyles.small}`}>
          {t('groupCan.who', { roles: formatList(whoCan('ties').map((r) => t(`role.${r}.name`)), language) })}
        </p>
      </section>
    );
  const asked = tie.actions.find((a) => a.action === confirming);
  const blocked = sharedBlock(tie.actions);
  const askedLabel = asked && tieLabel(asked.action, pair.type);
  return (
    <>
      <section
        ref={section}
        className={fstyles.tie}
        aria-label={t('fanbasesUi.tie.title')}
        data-testid="fanbase-tie"
        onFocus={() => (held.current = true)}
        onBlur={() => (held.current = false)}
      >
        <h2><FactWord topic="word.fanbases.diplomacy" label={t('fanbasesUi.tie.title')} /></h2>
        {tie.pending && (
          <p className={styles.notice} data-testid="tie-pending">
            {t(tiePendingKey(tie.pending.stage), { date: formatDate(tie.pending.dueOn, language, false) })}
          </p>
        )}
        {blocked && (
          <p id={SHARED_REASON_ID} className={`${styles.dim} ${fstyles.small}`}>
            {t(blocked)}
          </p>
        )}
        {tie.actions.map((a) => (
          <Action
            key={a.action}
            a={a}
            label={tieLabel(a.action, pair.type)}
            reasonAbove={blocked !== null}
            onPress={() => {
              if (a.blockedKey !== null || gameStore.getState().busy) return;
              onAct();
              setConfirming(a.action);
            }}
          />
        ))}
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {asked && askedLabel && (
        <ConfirmDialog
          title={t(`fanbasesUi.tie.action.${askedLabel}`)}
          body={t(tieConfirmKey(askedLabel, asked.alone), { club: pair.b.club.name })}
          danger={asked.action === 'break'}
          onConfirm={() => {
            setConfirming(null);
            void actions.dispatch(tieCommand(asked.action, pair.b.club.id));
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}
