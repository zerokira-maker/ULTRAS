import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { formatDate } from '../format';
import { QueryView } from './football/common';
import { EquipmentPanel } from './group/EquipmentPanel';
import { HqPanel } from './group/HqPanel';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';

/** Place and stock of the group (sez. 12, 18.5): take or change the hq; hq and home storage, move and throw away. */
export function InventoryScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const [version, setVersion] = useState(0);
  const q = useSimQuery((c) => c.getInventory(), [snapshot, version]);
  const v = q.data;
  const run = async (command: Record<string, unknown>): Promise<void> => {
    await actions.dispatch(command);
    setVersion((n) => n + 1);
  };
  return (
    <section className={styles.screen} aria-labelledby="inventory-title">
      <h1 id="inventory-title">{t('inventory.title')}</h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={v !== null}>
        {v && (
          <>
            {!v.hasGroup && <p className={styles.notice}>{t('inventory.noGroup')}</p>}
            {v.hq && <HqPanel hq={v.hq} />}
            {v.equipment && <EquipmentPanel equipment={v.equipment} />}
            <h2>{t('inventory.stock')}</h2>
            <p className={styles.dim}>{t('inventory.totals', { legal: v.legalUnits, illegal: v.illegalUnits })}</p>
            <p className={styles.dim}>
              {t('inventory.searchInfo', { heat: v.groupHeat, threshold: v.searchThreshold })}
              {v.lastSearch ? ` · ${t('inventory.lastSearch', { date: formatDate(v.lastSearch, language, false) })}` : ''}
            </p>
            {!v.canManage && <p className={styles.notice}>{t('inventory.noAccess')}</p>}
            {v.stacks.length === 0 ? (
              <p className={styles.dim}>{t('inventory.empty')}</p>
            ) : (
              <div className={gstyles.tableWrap}>
                <table className={gstyles.dense} data-testid="inventory-table">
                  <thead>
                    <tr>
                      <th scope="col" className={gstyles.left}>
                        {t('inventory.column.item')}
                      </th>
                      <th scope="col" className={gstyles.left}>
                        {t('inventory.column.storage')}
                      </th>
                      <th scope="col">{t('inventory.column.quantity')}</th>
                      <th scope="col">{t('inventory.column.impact')}</th>
                      <th scope="col" className={gstyles.left}>
                        {t('inventory.column.risk')}
                      </th>
                      <th scope="col" className={gstyles.left}>
                        {t('inventory.column.actions')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.stacks.map((s) => {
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
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </QueryView>
    </section>
  );
}
