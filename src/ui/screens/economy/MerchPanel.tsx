import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FundraiserView, MerchRow, MerchView } from '@/sim/economy/merchViews';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { formatCurrency, formatNumber } from '../../format';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import styles from '../screens.module.css';
import vstyles from '../curva/curva.module.css';

const rowKey = (type: MerchRow['type']) => `merch-${type}`;

/** A collection or a party: what it can bring, what it costs, when. */
function FundraiserRow({ what, view, onPress }: { what: 'collection' | 'party'; view: FundraiserView; onPress: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const euro = (amount: number) => formatCurrency(amount, language);
  const id = `fund-${what}`;
  const params = {
    from: euro(view.from),
    to: euro(view.to),
    cost: euro(view.cost),
    guestsFrom: view.guestsFrom,
    guestsTo: view.guestsTo,
    date: view.plannedOn ?? '',
  };
  const text = (
    <>
      <p className={vstyles.sub}>{t(view.plannedOn ? 'merchUi.planned' : `merchUi.${what}Line`, params)}</p>
      {view.restsUntil && <p className={vstyles.small}>{t('merchUi.rests', { date: view.restsUntil })}</p>}
    </>
  );
  if (!view.mine)
    return (
      <FocusStop focusKey={id} className={vstyles.item} data-testid={id}>
        <strong className={vstyles.name}>{t(`merchUi.${what}`)}</strong>
        {text}
        <p className={vstyles.small}>{t(`merchUi.notMine.${what}`)}</p>
      </FocusStop>
    );
  return (
    <ActionRow
      id={id}
      name={t(`merchUi.${what}`)}
      label={t(`merchUi.${what}Do`)}
      blockedKey={view.blockedKey}
      onPress={onPress}
    >
      {text}
    </ActionRow>
  );
}

/** Merchandise, collections and parties of the group (sez. 21). */
export function MerchPanel({ merch }: { merch: MerchView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const { access, rows, room, matches, seller } = merch;
  const kept = useKeptFocus(merch, [rowKey('scarf')]);
  const keptFund = useKeptFocus(merch, ['fund-collection']);
  const [confirming, setConfirming] = useState(false);
  const euro = (amount: number) => formatCurrency(amount, language);
  const text = (r: MerchRow) => (
    <>
      <p className={vstyles.sub}>
        {[
          t('merchUi.stock', { count: r.stock }),
          r.arriving > 0 && t(r.inParts ? 'merchUi.arrivingParts' : 'merchUi.arriving', { count: r.arriving, date: r.arrivesOn }),
          r.old > 0 && t('merchUi.old', { count: r.old, price: euro(r.oldPrice) }),
          t('merchUi.sold', { count: r.sold }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className={vstyles.small}>{t('merchUi.price', { cost: euro(r.batchCost), batch: r.batch, price: euro(r.price) })}</p>
      {matches > 0 && (
        <p className={vstyles.small} data-testid={`${rowKey(r.type)}-expected`}>
          {t('merchUi.expected', { match: formatNumber(r.perMatch, language), season: r.toCome })}
        </p>
      )}
    </>
  );
  return (
    <>
      <section {...kept} className={styles.panel} aria-labelledby="merch-title" data-testid="merch-panel">
        <h2 id="merch-title">
          <FactWord topic="word.economy.merch" label={t('merchUi.title')} />
        </h2>
        <p className={styles.dim}>{t('merchUi.hint', { days: merch.deliveryDays })}</p>
        <p className={styles.dim}>{t(`merchUi.access.${access ?? 'none'}`)}</p>
        <p data-testid="merch-state">
          {[
            seller ? t('merchUi.seller', { name: seller }) : t('merchUi.noSeller'),
            matches > 0 ? t('merchUi.matches', { count: matches }) : t('merchUi.matchesNone'),
            room > 0 ? t('merchUi.room', { count: room }) : t('merchUi.roomNone'),
          ].join(' ')}
        </p>
        <ul className={styles.list}>
          {rows.map((r) =>
            access ? (
              <ActionRow
                key={r.type}
                id={rowKey(r.type)}
                name={t(`merch.name.${r.type}`)}
                label={t('merchUi.order')}
                blockedKey={r.blockedKey}
                onPress={() => void actions.dispatch({ type: 'orderMerch', item: r.type, batches: 1 })}
              >
                {text(r)}
              </ActionRow>
            ) : (
              <FocusStop key={r.type} focusKey={rowKey(r.type)} className={vstyles.item} data-testid={rowKey(r.type)}>
                <strong className={vstyles.name}>{t(`merch.name.${r.type}`)}</strong>
                {text(r)}
              </FocusStop>
            ),
          )}
        </ul>
      </section>
      <section {...keptFund} className={styles.panel} aria-labelledby="fund-title" data-testid="fund-panel">
        <h2 id="fund-title">
          <FactWord topic="word.economy.fund" label={t('merchUi.fundTitle')} />
        </h2>
        <p className={styles.dim}>{t('merchUi.fundHint')}</p>
        <ul className={styles.list}>
          <FundraiserRow what="collection" view={merch.collection} onPress={() => void actions.dispatch({ type: 'holdCollection' })} />
          <FundraiserRow what="party" view={merch.party} onPress={() => setConfirming(true)} />
        </ul>
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {confirming && (
        <ConfirmDialog
          title={t('merchUi.confirmParty')}
          body={t('merchUi.confirmPartyText', { cost: euro(merch.party.cost), from: euro(merch.party.from), to: euro(merch.party.to) })}
          onConfirm={() => {
            setConfirming(false);
            void actions.dispatch({ type: 'planParty' });
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}
