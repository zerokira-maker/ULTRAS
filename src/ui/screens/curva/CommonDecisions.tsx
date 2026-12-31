import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CommonKind } from '@/data/schemas/curvaBalance';
import type { CommonOptionView, CurvaTableView } from '@/sim/curva/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { FocusStop } from '../../components/FocusStop';
import { formatDate, formatList } from '../../format';
import { FactWord } from '../../guide/Words';
import { gameStore, useGameActions } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useLanguage } from '../shared';
import { commonLabel, confirmMode, optionActions, optionsBlock } from './logic';
import { useKeptFocus } from './useKeptFocus';
import styles from '../screens.module.css';
import cstyles from './curva.module.css';

export const PLAN_FOCUS_KEY = 'curva-plan';
const SHARED_REASON_ID = 'common-blocked';
const optionFocusKey = (kind: CommonKind) => `common-${kind}`;

function Option({
  option,
  label,
  reasonAbove,
  onPress,
}: {
  option: CommonOptionView;
  label: 'propose' | 'decide';
  /** The reason of the block is already said at the top of the section. */
  reasonAbove: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { kind, blockedKey, mood, against, out } = option;
  const name = t(`curva.common.${kind}.name`);
  const reasonId = reasonAbove ? SHARED_REASON_ID : `common-blocked-${kind}`;
  return (
    <li className={styles.row} data-testid={`common-${kind}`}>
      <div className={cstyles.text}>
        <strong className={cstyles.name}>{name}</strong>
        <p className={cstyles.sub}>{t(`curva.common.${kind}.hint`)}</p>
        <p>
          <FactWord topic="word.curva.mood" label={t('curvaUi.table.mood')} />: <strong>{t(`curvaUi.table.moods.${mood}`)}</strong>
        </p>
        {against.length > 0 && (
          <p className={cstyles.small}>
            {t('curvaUi.table.against', { groups: formatList(against, language) })}
          </p>
        )}
        {out.length > 0 && (
          <p className={cstyles.small}>{t('curvaUi.table.out', { groups: formatList(out, language) })}</p>
        )}
        {blockedKey && !reasonAbove && (
          <p id={reasonId} className={cstyles.sub}>
            {t(blockedKey)}
          </p>
        )}
      </div>
      {/* aria-disabled, not disabled: the focus still gets here, and with it the reason. */}
      <FocusButton
        focusKey={optionFocusKey(kind)}
        className={cstyles.action}
        aria-label={`${t(`curvaUi.table.${label}`)}: ${name}`}
        aria-disabled={blockedKey !== null}
        aria-describedby={blockedKey ? reasonId : undefined}
        onPress={onPress}
      >
        {t(`curvaUi.table.${label}`)}
      </FocusButton>
    </li>
  );
}

function Decision({ decision }: { decision: NonNullable<CurvaTableView['decision']> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <div className={styles.notice} data-testid="common-decision">
      <p>
        {t(`curvaUi.table.decision.${decision.stage}`, {
          decision: t(`curva.common.${decision.kind}.name`),
          group: decision.group,
          date: formatDate(decision.dueOn, language, false),
        })}
      </p>
      {decision.joined.length > 0 && (
        <p>{t('curvaUi.table.joined', { groups: formatList(decision.joined, language) })}</p>
      )}
    </div>
  );
}

/** What the whole curva does at the next match, and what the protagonist's word is worth (sez. 9.1, 13). */
export function CommonDecisions({ table, fallback }: { table: CurvaTableView; fallback: readonly string[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const [confirming, setConfirming] = useState<CommonKind | null>(null);
  const kept = useKeptFocus(table, [PLAN_FOCUS_KEY, ...fallback]);
  const { voice, match, options, decision } = table;
  const blocked = optionsBlock(table);
  const asked = options.find((o) => o.kind === confirming);
  return (
    <>
      <section {...kept} className={styles.panel} aria-labelledby="curva-common-title" data-testid="curva-common">
        <h2 id="curva-common-title">
          <FactWord topic="word.curva.common" label={t('curvaUi.table.title')} />
        </h2>
        <p className={voice ? undefined : styles.dim}>
          {t(voice ? `curvaUi.table.voice.${voice}` : 'curvaUi.table.noVoice')}
        </p>
        {match ? (
          <div className={styles.row}>
            <span>
              {t(`curvaUi.table.match.${match.home ? 'home' : 'away'}`, {
                opponent: match.opponent.name,
                date: formatDate(match.date, language, false),
              })}
            </span>
            {/* What a decision needs is prepared there; it is also a stop when the options go away. */}
            <FocusButton
              focusKey={PLAN_FOCUS_KEY}
              aria-label={t('matchday.openPlanFor', { opponent: match.opponent.name })}
              onPress={() => uiStore.getState().openMatchPlan(match.id)}
            >
              {t('matchday.openPlan')}
            </FocusButton>
          </div>
        ) : (
          <p className={styles.dim}>{t('curvaUi.table.noMatch')}</p>
        )}
        {blocked && (
          <p id={SHARED_REASON_ID} className={cstyles.sub}>
            {t(blocked)}
          </p>
        )}
        {decision ? (
          <Decision decision={decision} />
        ) : (
          options.length > 0 && (
            <ul className={styles.list}>
              {options.map((o) =>
                voice && optionActions(table) ? (
                  <Option
                    key={o.kind}
                    option={o}
                    label={commonLabel(voice)}
                    reasonAbove={blocked !== null}
                    onPress={() => {
                      if (o.blockedKey === null && !gameStore.getState().busy) setConfirming(o.kind);
                    }}
                  />
                ) : (
                  <FocusStop key={o.kind} className={cstyles.item} data-testid={`common-${o.kind}`}>
                    <strong className={cstyles.name}>{t(`curva.common.${o.kind}.name`)}</strong>
                    <p className={cstyles.sub}>{t(`curva.common.${o.kind}.hint`)}</p>
                  </FocusStop>
                ),
              )}
            </ul>
          )
        )}
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {asked && voice && (
        <ConfirmDialog
          title={`${t(`curvaUi.table.${commonLabel(voice)}`)}: ${t(`curva.common.${asked.kind}.name`)}`}
          body={[
            t(`curvaUi.confirm.${confirmMode(voice)}`, { decision: t(`curva.common.${asked.kind}.name`) }),
            ...(asked.against.length > 0
              ? [t('curvaUi.table.against', { groups: formatList(asked.against, language) })]
              : []),
          ].join(' ')}
          onConfirm={() => {
            setConfirming(null);
            void actions.dispatch({ type: 'proposeCommon', kind: asked.kind });
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}
