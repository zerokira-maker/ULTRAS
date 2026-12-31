import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { InventoryView } from '@/sim/group/inventoryViews';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { SortHeader, TableBox, useSort } from '../components/Table';
import type { SortColumns } from '../components/sorting';
import { formatDate } from '../format';
import { FactWord, ScreenWord } from '../guide/Words';
import { QueryView } from './football/common';
import { EquipmentPanel } from './group/EquipmentPanel';
import { JoinNotice } from './group/JoinNotice';
import { HqPanel } from './group/HqPanel';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';

type Stack = InventoryView['stacks'][number];
type SortKey = 'item' | 'storage' | 'quantity' | 'impact' | 'risk';
const RISKS = ['low', 'medium', 'high'];
const columnsOf = (t: TFunction): SortColumns<Stack, SortKey> => ({
  item: { value: (s) => t(`item.type.${s.type}`), dir: 'asc' },
  storage: { value: (s) => t(`item.storage.${s.storage}`), dir: 'asc' },
  quantity: { value: (s) => s.quantity, dir: 'desc' },
  impact: { value: (s) => s.impact, dir: 'desc' },
  risk: { value: (s) => (s.illegal ? RISKS.indexOf(s.searchRisk) : null), dir: 'desc' },
});

/** What is in store, and what can be done with it. */
function StockTable({ view: v, run }: { view: InventoryView; run: (command: Record<string, unknown>) => Promise<void> }) {
  const { t } = useTranslation();
  const busy = useGameStore((s) => s.busy);
  const { sorted, head } = useSort(v.stacks, useMemo(() => columnsOf(t), [t]));
  return (
    <TableBox>
      <table className={gstyles.dense} data-testid="inventory-table">
        <thead>
          <tr>
            <SortHeader label={t('inventory.column.item')} {...head('item')} className={gstyles.left} />
            <SortHeader label={t('inventory.column.storage')} {...head('storage')} topic="word.inventory.storage" className={gstyles.left} />
            <SortHeader label={t('inventory.column.quantity')} {...head('quantity')} />
            <SortHeader label={t('inventory.column.impact')} {...head('impact')} topic="word.inventory.impact" />
            <SortHeader label={t('inventory.column.risk')} {...head('risk')} topic="word.inventory.risk" className={gstyles.left} />
            {v.canManage && (
              <th scope="col" className={gstyles.left}>
                {t('inventory.column.actions')}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map((s) => {
            const other = s.storage === 'hq' ? 'home' : 'hq';
            const canMove = v.canManage && !busy && (other === 'home' || v.hqRoom > 0);
            // Into the hq, only as many as fit.
            const all = other === 'home' ? s.quantity : Math.min(s.quantity, v.hqRoom);
            return (
              <tr key={s.itemId}>
                <td className={gstyles.left}>
                  {t(`item.type.${s.type}`)}
                  {s.illegal && <span className={gstyles.badge}>{t('inventory.illegal')}</span>}
                </td>
                <td className={gstyles.left}>{t(`item.storage.${s.storage}`)}</td>
                <td>{s.quantity}</td>
                <td>{s.impact}</td>
                <td className={gstyles.left}>{s.illegal ? t(`matchday.hint.${s.searchRisk}`) : '—'}</td>
                {v.canManage && (
                <td className={gstyles.left}>
                  <FocusButton
                    disabled={!canMove}
                    aria-label={t('inventory.moveOne', { item: t(`item.type.${s.type}`), storage: t(`item.storage.${other}`) })}
                    onPress={() => void run({ type: 'moveItems', itemId: s.itemId, storage: other, quantity: 1 })}
                  >
                    {t('inventory.moveOneShort', { storage: t(`item.storage.${other}`) })}
                  </FocusButton>
                  <FocusButton
                    disabled={!canMove}
                    aria-label={t('inventory.moveAll', { item: t(`item.type.${s.type}`), storage: t(`item.storage.${other}`) })}
                    onPress={() => void run({ type: 'moveItems', itemId: s.itemId, storage: other, quantity: all })}
                  >
                    {t('inventory.moveAllShort', { storage: t(`item.storage.${other}`) })}
                  </FocusButton>
                  <FocusButton
                    variant="danger"
                    disabled={!v.canManage || busy}
                    aria-label={t('inventory.discardOne', { item: t(`item.type.${s.type}`) })}
                    onPress={() => void run({ type: 'discardItems', itemId: s.itemId, quantity: 1 })}
                  >
                    {t('inventory.discardOneShort')}
                  </FocusButton>
                  <FocusButton
                    variant="danger"
                    disabled={!v.canManage || busy}
                    aria-label={t('inventory.discardAll', { item: t(`item.type.${s.type}`) })}
                    onPress={() => void run({ type: 'discardItems', itemId: s.itemId, quantity: s.quantity })}
                  >
                    {t('inventory.discardAllShort')}
                  </FocusButton>
                </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableBox>
  );
}

/** Place and stock of the group (sez. 12, 18.5): take or change the hq; hq and home storage, move and throw away. */
export function InventoryScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const [version, setVersion] = useState(0);
  const q = useSimQuery((c) => c.getInventory(), [snapshot, version]);
  const v = q.data;
  const run = async (command: Record<string, unknown>): Promise<void> => {
    await actions.dispatch(command);
    setVersion((n) => n + 1);
  };
  return (
    <section className={styles.screen} aria-labelledby="inventory-title">
      <h1 id="inventory-title"><ScreenWord screen="inventory" label={t('inventory.title')} /></h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={v !== null} retry={q.retry}>
        {v && (
          <>
            {!v.hasGroup && <p className={styles.notice}>{t('inventory.noGroup')}</p>}
            <JoinNotice />
            {v.hq && <HqPanel hq={v.hq} />}
            {v.equipment && <EquipmentPanel equipment={v.equipment} />}
            <h2><FactWord topic="word.inventory.storage" label={t('inventory.stock')} /></h2>
            <p className={styles.dim}>{t('inventory.totals', { legal: v.legalUnits, illegal: v.illegalUnits })}</p>
            <p className={styles.dim}>
              {t('inventory.searchInfo', { heat: v.groupHeat, threshold: v.searchThreshold })}
              {v.lastSearch ? ` · ${t('inventory.lastSearch', { date: formatDate(v.lastSearch, language, false) })}` : ''}
            </p>
            {!v.canManage && <p className={styles.notice}>{t('inventory.noAccess')}</p>}
            {v.stacks.length === 0 ? (
              <p className={styles.dim}>{t('inventory.empty')}</p>
            ) : (
              <StockTable view={v} run={run} />
            )}
          </>
        )}
      </QueryView>
    </section>
  );
}
