import { useTranslation } from 'react-i18next';
import type { EquipmentRow, EquipmentView } from '@/sim/group/equipmentViews';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { formatCurrency } from '../../format';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import styles from '../screens.module.css';
import vstyles from '../curva/curva.module.css';

const rowKey = (type: EquipmentRow['type']) => `equipment-${type}`;
const ALL = 'equipment-missing';

/** Flags, drums and megaphones of the group: what there is, what it takes, and buying more (sez. 12). */
export function EquipmentPanel({ equipment }: { equipment: EquipmentView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const { access, rows, missing } = equipment;
  const kept = useKeptFocus(equipment, [rowKey('flag')]);
  const euro = (amount: number) => formatCurrency(amount, language);
  const buy = (units: Partial<Record<EquipmentRow['type'], number>>) => void actions.dispatch({ type: 'buyEquipment', units });
  const text = (r: EquipmentRow) => (
    <>
      <p className={vstyles.sub}>{t(`equipUi.what.${r.type}`)}</p>
      <p className={vstyles.small} data-testid={`${rowKey(r.type)}-numbers`}>
        {[
          t('equipUi.have', { count: r.have }),
          t('equipUi.need', { count: r.need }),
          t('equipUi.wear', { percent: r.wear }),
          t('equipUi.price', { amount: euro(r.price) }),
        ].join(' · ')}
      </p>
    </>
  );
  return (
    <section {...kept} className={styles.panel} aria-labelledby="equipment-title" data-testid="equipment-panel">
      <h2 id="equipment-title"><FactWord topic="word.group.equipment" label={t('equipUi.title')} /></h2>
      <p className={styles.dim}>{t('equipUi.hint')}</p>
      <p className={styles.dim}>{t(`equipUi.access.${access ?? 'none'}`)}</p>
      <ul className={styles.list}>
        {rows.map((r) =>
          access ? (
            <ActionRow
              key={r.type}
              id={rowKey(r.type)}
              name={t(`item.type.${r.type}`)}
              label={t('equipUi.buyOne')}
              blockedKey={r.blockedKey}
              onPress={() => buy({ [r.type]: 1 })}
            >
              {text(r)}
            </ActionRow>
          ) : (
            <FocusStop key={r.type} focusKey={rowKey(r.type)} className={vstyles.item} data-testid={rowKey(r.type)}>
              <strong className={vstyles.name}>{t(`item.type.${r.type}`)}</strong>
              {text(r)}
            </FocusStop>
          ),
        )}
        {access && missing && (
          <ActionRow
            id={ALL}
            name={t('equipUi.missing')}
            label={t('equipUi.buyMissing')}
            blockedKey={missing.blockedKey}
            onPress={() => buy(missing.units)}
          >
            <p className={vstyles.small}>{t('equipUi.missingLine', { what: t(missing.namesKey), amount: euro(missing.cost) })}</p>
          </ActionRow>
        )}
      </ul>
      {!missing && (
        <p className={styles.dim} data-testid="equipment-complete">
          {t('equipUi.nothingMissing')}
        </p>
      )}
    </section>
  );
}
