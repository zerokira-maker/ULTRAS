import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HqPlaceView, HqView } from '@/sim/group/hqViews';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { formatCurrency } from '../../format';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import styles from '../screens.module.css';
import cstyles from '../career/career.module.css';
import vstyles from '../curva/curva.module.css';

const placeKey = (place: HqPlaceView['place']) => `hq-${place}`;

/** What a place gives and what it costs. */
function PlaceText({ p, owed }: { p: HqPlaceView; owed: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const euro = (amount: number) => formatCurrency(amount, language);
  const gives = [
    p.capacity > 0 ? t('hqUi.capacity', { units: p.capacity }) : t('hqUi.noCapacity'),
    p.daysSaved > 0 && t('hqUi.workshop', { percent: p.daysSaved }),
    p.meetingRoom > 0 && t('hqUi.meetingRoom', { points: p.meetingRoom }),
    p.bar > 0 && t('hqUi.bar', { amount: euro(p.bar) }),
  ].filter(Boolean);
  return (
    <>
      <p className={vstyles.sub}>{gives.join(' · ')}</p>
      <p className={vstyles.small}>
        {[t('hqUi.rentLine', { amount: euro(p.rent) }), t('hqUi.balance', { amount: euro(p.balance) })].join(' · ')}
      </p>
      {!p.current && p.cost > 0 && <p className={vstyles.small}>{t(owed ? 'hqUi.costOwed' : 'hqUi.cost', { amount: euro(p.cost) })}</p>}
      {p.chance && (
        <p className={vstyles.small}>
          {t('hqUi.chance')}: <strong>{t(`hqUi.chances.${p.chance}`)}</strong>
        </p>
      )}
    </>
  );
}

/** The place of the group: the leader takes, changes or gives it up, the hq-manager proposes (sez. 12). */
export function HqPanel({ hq }: { hq: HqView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const [confirming, setConfirming] = useState<HqPlaceView | null>(null);
  const kept = useKeptFocus(hq, hq.places.map((p) => placeKey(p.place)));
  const euro = (amount: number) => formatCurrency(amount, language);
  const nameOf = (p: HqPlaceView) => t(`groupUi.hq.${p.place}`);
  const verb = (p: HqPlaceView) => {
    if (hq.access === 'manager') return t('hqUi.propose');
    if (p.place === 'none') return t('hqUi.leave');
    return t(hq.place === 'none' ? 'hqUi.take' : 'hqUi.move');
  };
  return (
    <>
      <section {...kept} className={styles.panel} aria-labelledby="hq-title" data-testid="hq-panel">
        <h2 id="hq-title"><FactWord topic="word.group.hqPlace" label={t('hqUi.title')} /></h2>
        <dl className={cstyles.stats}>
          <div>
            <dt>{t('hqUi.today')}</dt>
            <dd data-testid="hq-today">{t(`groupUi.hq.${hq.place}`)}</dd>
          </div>
          <div>
            <dt><FactWord topic="word.finance.rent" label={t('hqUi.rent')} /></dt>
            <dd>{euro(hq.rent)}</dd>
          </div>
          <div>
            <dt><FactWord topic="word.group.store" label={t('hqUi.store')} /></dt>
            <dd data-testid="hq-store">{t('hqUi.used', { used: hq.used, capacity: hq.capacity })}</dd>
          </div>
        </dl>
        {hq.boxes > 0 && (
          <p className={styles.dim} data-testid="hq-boxes">
            {t('hqUi.boxes', { count: hq.boxes })}
          </p>
        )}
        {hq.boxesHome > 0 && <p className={styles.dim}>{t('hqUi.boxesHome', { count: hq.boxesHome })}</p>}
        {hq.owed > 0 && (
          <p className={styles.notice} data-testid="hq-owed">
            {t('hqUi.owed', { owed: euro(hq.owed), limit: euro(hq.limit) })}
          </p>
        )}
        <p className={styles.dim}>{t(`hqUi.who.${hq.access ?? 'none'}`)}</p>
        <ul className={styles.list}>
          {hq.places.map((p) =>
            hq.access && !p.current ? (
              <ActionRow
                key={p.place}
                id={placeKey(p.place)}
                name={nameOf(p)}
                label={verb(p)}
                blockedKey={p.blockedKey}
                onPress={() => setConfirming(p)}
              >
                <PlaceText p={p} owed={hq.owed > 0} />
              </ActionRow>
            ) : (
              // Same focus key as its button: after the move the focus stays on the row.
              <FocusStop key={p.place} focusKey={placeKey(p.place)} className={vstyles.item} data-testid={placeKey(p.place)}>
                <strong className={vstyles.name}>
                  {nameOf(p)}
                  {p.current && ` — ${t('hqUi.current')}`}
                </strong>
                <PlaceText p={p} owed={false} />
              </FocusStop>
            ),
          )}
        </ul>
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {confirming && (
        <ConfirmDialog
          title={`${verb(confirming)}: ${nameOf(confirming)}`}
          body={[
            confirming.place === 'none'
              ? t('hqUi.confirmNone')
              : t('hqUi.confirm', { cost: euro(confirming.cost), rent: euro(confirming.rent) }),
            confirming.place === 'none' && confirming.cost > 0 && t('hqUi.confirmOwed', { cost: euro(confirming.cost) }),
            hq.used > confirming.capacity && t('hqUi.confirmHome', { units: hq.used - confirming.capacity }),
            hq.access === 'manager' && t('hqUi.confirmProposal'),
          ]
            .filter(Boolean)
            .join(' ')}
          danger={confirming.place === 'none'}
          onConfirm={() => {
            setConfirming(null);
            void actions.dispatch({ type: 'setHq', level: confirming.place === 'none' ? null : confirming.place });
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}
