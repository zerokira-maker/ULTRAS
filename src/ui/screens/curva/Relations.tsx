import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MediationView } from '@/sim/curva/views';
import type { CurvaVoice } from '@/sim/curva/types';
import type { CurvaRelationView } from '@/sim/group/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import { gameStore, useGameActions } from '../../store/gameStore';
import { mediationAccess, mediationOf } from './logic';
import { useKeptFocus } from './useKeptFocus';
import styles from '../screens.module.css';
import cstyles from './curva.module.css';

const SHARED_REASON_ID = 'mediate-blocked';
const rowKey = (r: { a: string; b: string }) => `relation-${r.a}-${r.b}`;

/** How the groups get on, worst first; spokesperson and capo ultras can mediate where it is tense. */
export function Relations({
  relations,
  mediations,
  names,
  voice,
  fallback,
}: {
  relations: CurvaRelationView[];
  mediations: MediationView[];
  names: ReadonlyMap<string, string>;
  voice: CurvaVoice | null;
  fallback: readonly string[];
}) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const [confirming, setConfirming] = useState<MediationView | null>(null);
  const kept = useKeptFocus(relations, [...relations.map(rowKey), ...fallback]);
  const { buttons, reason } = mediationAccess(voice, mediations);
  const pair = (r: { a: string; b: string }) => ({ group: names.get(r.a) ?? '', other: names.get(r.b) ?? '' });
  return (
    <>
      <section {...kept} className={styles.panel} aria-labelledby="curva-relations-title">
        <h2 id="curva-relations-title">
          <FactWord topic="word.curva.relations" label={t('curvaUi.relationsTitle')} />
        </h2>
        {reason && (
          <p id={SHARED_REASON_ID} className={cstyles.sub}>
            {t(reason)}
          </p>
        )}
        {relations.length === 0 ? (
          <p className={styles.dim}>{t('curvaUi.noRelations')}</p>
        ) : (
          <ul className={styles.list} data-testid="curva-relations">
            {relations.map((r) => {
              const { group, other } = pair(r);
              const text = (
                <>
                  {group} – {other}
                  <span className={cstyles.sub}>
                    {t(`curva.relation.${r.type}`)} ({r.value})
                  </span>
                </>
              );
              const m = buttons ? mediationOf(mediations, r.a, r.b) : null;
              if (!m)
                return (
                  <FocusStop key={rowKey(r)} focusKey={rowKey(r)} className={cstyles.item}>
                    {text}
                  </FocusStop>
                );
              const reasonId = reason ? SHARED_REASON_ID : `mediate-blocked-${r.a}-${r.b}`;
              return (
                <li key={rowKey(r)} className={styles.row} data-testid={`mediate-${m.a}-${m.b}`}>
                  <div className={cstyles.text}>
                    {text}
                    <span className={cstyles.small}>
                      {t('curvaUi.mediate.chance')}: <strong>{t(`curvaUi.mediate.chances.${m.chance}`)}</strong>
                    </span>
                    {m.blockedKey && !reason && (
                      <p id={reasonId} className={cstyles.sub}>
                        {t(m.blockedKey)}
                      </p>
                    )}
                  </div>
                  <FocusButton
                    focusKey={rowKey(r)}
                    className={cstyles.action}
                    aria-label={`${t('curvaUi.mediate.button')}: ${group} – ${other}`}
                    hint={{ topic: 'word.curva.mediate', name: t('curvaUi.mediate.button') }}
                    aria-disabled={m.blockedKey !== null}
                    aria-describedby={m.blockedKey ? reasonId : undefined}
                    onPress={() => {
                      if (m.blockedKey === null && !gameStore.getState().busy) setConfirming(m);
                    }}
                  >
                    {t('curvaUi.mediate.button')}
                  </FocusButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {confirming && (
        <ConfirmDialog
          title={t('curvaUi.mediate.button')}
          body={t('curvaUi.mediate.confirm', pair(confirming))}
          onConfirm={() => {
            setConfirming(null);
            void actions.dispatch({ type: 'mediateCurva', a: confirming.a, b: confirming.b });
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}
