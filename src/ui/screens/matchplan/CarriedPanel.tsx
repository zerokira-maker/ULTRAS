import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { MatchdayPlanView } from '@/sim/support/views';
import { FocusButton } from '../../components/FocusButton';
import { FactWord } from '../../guide/Words';
import styles from '../screens.module.css';
import pstyles from './matchplan.module.css';

/**
 * "What to bring" (sez. 16.1, 18.5): units of the group stock carried to the stadium, with the gate risk. Flags,
 * drums and megaphones go by themselves until he changes them.
 */
export function CarriedPanel({
  view,
  editable,
  note,
  maxCarried,
  onSet,
}: {
  view: MatchdayPlanView;
  editable: boolean;
  /** Whose job it is, when it is not the protagonist's. */
  note: ReactNode;
  maxCarried: number;
  /** Replaces the whole selection (setCarried). `equipmentChosen`: flags, drums and megaphones are his call. */
  onSet: (carried: Record<string, number>, equipmentChosen: boolean) => void;
}) {
  const { t } = useTranslation();
  const { carried, equipmentChosen } = view.plan;
  /** Units that serve; undefined for what never goes by itself. */
  const serving = (type: string): number | undefined => (view.equipmentNeed as Record<string, number>)[type];
  const hasEquipment = view.stock.some((s) => serving(s.type) !== undefined);
  const hintClass = (h: 'low' | 'medium' | 'high') => (h === 'low' ? pstyles.hintLow : h === 'high' ? pstyles.hintHigh : '');
  const change = (itemId: string, type: string, delta: number, stock: number): void => {
    // Only what is still in stock: units may have gone since they were chosen.
    const next: Record<string, number> = {};
    for (const s of view.stock) if (carried[s.itemId]) next[s.itemId] = Math.min(carried[s.itemId]!, s.quantity);
    const value = Math.min(Math.min(stock, maxCarried), Math.max(0, (next[itemId] ?? 0) + delta));
    if (value <= 0) delete next[itemId];
    else next[itemId] = value;
    onSet(next, equipmentChosen || serving(type) !== undefined);
  };
  return (
    <div className={styles.panel} data-testid="carried-panel">
      <h2><FactWord topic="word.plan.carried" label={t('inventory.carried.title')} /></h2>
      {note}
      <p className={styles.dim}>{t('inventory.carried.hint', { max: maxCarried })}</p>
      {hasEquipment && <p className={styles.dim}>{t(equipmentChosen ? 'inventory.carried.chosen' : 'inventory.carried.auto')}</p>}
      {view.stock.length === 0 ? (
        <p className={styles.dim}>{t('inventory.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {view.stock.map((s) => {
            const n = carried[s.itemId] ?? 0;
            return (
              <li key={s.itemId} className={pstyles.inline}>
                <span className={pstyles.grow}>
                  <strong>{t(`item.type.${s.type}`)}</strong>{' '}
                  <span className={styles.dim}>
                    {t('inventory.carried.stock', { storage: t(`item.storage.${s.storage}`), quantity: s.quantity })}
                    {serving(s.type) !== undefined && ` · ${t('inventory.carried.serve', { count: serving(s.type) })}`}
                  </span>
                  {s.illegal && (
                    <span className={hintClass(s.risk)}>
                      {' · '}
                      {t('inventory.carried.gateRisk', { risk: t(`matchday.hint.${s.risk}`) })}
                    </span>
                  )}
                </span>
                <FocusButton
                  aria-label={t('inventory.carried.less', { item: t(`item.type.${s.type}`) })}
                  disabled={!editable || n <= 0}
                  onPress={() => change(s.itemId, s.type, -1, s.quantity)}
                >
                  −
                </FocusButton>
                <span data-testid={`carried-${s.itemId}`}>{n}</span>
                <FocusButton
                  aria-label={t('inventory.carried.more', { item: t(`item.type.${s.type}`) })}
                  disabled={!editable || n >= Math.min(s.quantity, maxCarried)}
                  onPress={() => change(s.itemId, s.type, 1, s.quantity)}
                >
                  +
                </FocusButton>
              </li>
            );
          })}
        </ul>
      )}
      {/* Always there: the focus stays on it when the choice is taken back. */}
      {hasEquipment && editable && (
        <FocusButton
          focusKey="carried-reset"
          aria-disabled={!equipmentChosen}
          onPress={() => {
            if (equipmentChosen) onSet(carried, false);
          }}
        >
          {t('inventory.carried.reset')}
        </FocusButton>
      )}
      {view.prematch && view.prematch.carried.length > 0 && (
        <>
          <h3><FactWord topic="word.plan.gate" label={t('inventory.carried.gateTitle')} /></h3>
          <ul className={styles.list} data-testid="carried-gate">
            {view.prematch.carried.map((c) => (
              <li key={c.itemId} className={c.confiscated ? pstyles.hintHigh : ''}>
                {t(c.confiscated ? 'inventory.carried.confiscated' : 'inventory.carried.passed', {
                  item: t(`item.type.${c.type}`),
                  quantity: c.quantity,
                })}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
