import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { getCurrentFocusKey, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { FanbasesView, RivalryChangeView } from '@/sim/rivals/views';
import { FocusButton } from '../components/FocusButton';
import { NameText } from '../components/NameLink';
import { OptionGroup } from '../components/OptionGroup';
import { formatDate } from '../format';
import { FactWord, ScreenWord } from '../guide/Words';
import { useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { QueryView, Tabs } from './football/common';
import { PairCard } from './fanbases/PairCard';
import { PairTable, rowFocusKey } from './fanbases/PairTable';
import {
  openChange,
  selectedPair,
  typesIn,
  visiblePairs,
  withScope,
  withSelected,
  withType,
  type FanbasesScope,
  type FanbasesTypeFilter,
  type FanbasesUiState,
} from './fanbases/logic';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';
import fstyles from './fanbases/fanbases.module.css';

const update = (fanbases: FanbasesUiState) => uiStore.setState({ fanbases });

function Changes({
  changes,
  onOpen,
}: {
  changes: RivalryChangeView[];
  onOpen: (change: RivalryChangeView) => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <div className={styles.panel} data-testid="fanbase-changes">
      <h2><FactWord topic="word.fanbases.changes" label={t('fanbasesUi.changesTitle')} /></h2>
      {changes.length === 0 ? (
        <p className={styles.dim}>{t('fanbasesUi.noChanges')}</p>
      ) : (
        <ul className={styles.list}>
          {changes.map((c, i) => {
            const name = `${c.a.name} – ${c.b.name}`;
            return (
              <li key={`${c.key}-${c.date}-${i}`} className={fstyles.item}>
                <FocusButton
                  variant="nav"
                  className={fstyles.changeButton}
                  aria-label={t('fanbasesUi.open', { name })}
                  onPress={() => onOpen(c)}
                >
                  <NameText>{name}</NameText>
                </FocusButton>
                {t('fanbasesUi.change', {
                  from: t(`rivalry.type.${c.from}`),
                  to: t(`rivalry.type.${c.to}`),
                })}
                <span className={fstyles.sub}>{formatDate(c.date, language, false)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Fanbases({ data }: { data: FanbasesView }) {
  const { t } = useTranslation();
  const view = useUiStore((s) => s.fanbases);
  const rows = useMemo(() => visiblePairs(data.pairs, view), [data, view]);
  const selected = selectedPair(rows, view.key);
  const card = useRef<HTMLElement>(null);
  const jumping = useRef(false);

  // Back from a club page: on the row it was opened from, not at the top of the list.
  useEffect(() => {
    const { key } = uiStore.getState().fanbases;
    if (key !== null && document.activeElement === document.body) void setFocus(rowFocusKey(key));
  }, []);

  useEffect(() => {
    if (!selected || view.key === null) return;
    if (selected.key !== view.key) {
      // The game moved on and the selected row is gone: selection and focus go to the first one.
      if (getCurrentFocusKey() === rowFocusKey(view.key)) void setFocus(rowFocusKey(selected.key));
      update(withSelected(view, selected.key));
    } else if (jumping.current) {
      // Opened from the latest changes, which may be well below the card.
      jumping.current = false;
      void setFocus(rowFocusKey(selected.key)).then(() => card.current?.scrollIntoView({ block: 'nearest' }));
    }
  }, [view, selected]);

  return (
    <>
      <div className={gstyles.filters}>
        <OptionGroup<FanbasesScope>
          label={t('fanbasesUi.scope.label')}
          value={view.scope}
          onChange={(scope) => update(withScope(data.pairs, view, scope))}
          options={[
            { value: 'own', label: t('fanbasesUi.scope.own') },
            { value: 'all', label: t('fanbasesUi.scope.all') },
          ]}
        />
        <Tabs<FanbasesTypeFilter>
          label={t('fanbasesUi.filter.label')}
          value={view.type}
          onChange={(type) => update(withType(data.pairs, view, type))}
          options={[
            { value: 'all', label: t('fanbasesUi.filter.all') },
            ...typesIn(data.pairs, view.scope).map((type) => ({
              value: type,
              label: t(`rivalry.type.${type}`),
              topic: `word.fanbases.${type}` as const,
            })),
          ]}
        />
      </div>
      <div className={fstyles.layout}>
        {selected ? (
          <PairTable
            key={view.scope}
            rows={rows}
            scope={view.scope}
            selectedKey={selected.key}
            onSelect={(key) => update(withSelected(view, key))}
          />
        ) : (
          <p className={styles.dim}>{t('fanbasesUi.empty')}</p>
        )}
        <div className={fstyles.side}>
          {selected && (
            <PairCard
              pair={selected}
              cardRef={card}
              // Pinned: the first row may be another pair once the relation has changed.
              onAct={() => update(withSelected(view, selected.key))}
            />
          )}
          <Changes
            changes={data.changes}
            onOpen={(change) => {
              jumping.current = true;
              update(openChange(data.pairs, view, change));
            }}
          />
        </div>
      </div>
    </>
  );
}

/** Relations between fanbases (sez. 14, 26): ours or the whole country, with their history. */
export function FanbasesScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getFanbases(), [snapshot]);
  return (
    <section className={styles.screen} aria-labelledby="fanbases-title">
      <h1 id="fanbases-title"><ScreenWord screen="fanbases" label={t('fanbasesUi.title')} /></h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={q.data !== null} retry={q.retry}>
        {q.data && <Fanbases data={q.data} />}
      </QueryView>
    </section>
  );
}
