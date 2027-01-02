import { useTranslation } from 'react-i18next';
import { OptionGroup } from '../components/OptionGroup';
import { Enter } from '../components/Enter';
import { ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { QueryView } from './football/common';
import { GroupTab } from './justice/GroupTab';
import { SituationTab } from './justice/SituationTab';
import { TrialsTab } from './justice/TrialsTab';
import { currentTab, openTabs, waitingTrials, type JusticeTab } from './justice/logic';
import styles from './screens.module.css';
import mstyles from './media/media.module.css';

const TAB_TOPIC = {
  situation: 'screen.justice',
  trials: 'word.justice.trials',
  group: 'word.justice.groupTab',
} as const;

/** Questura and justice (sez. 19): who is watched, the trials and their lawyers, who may talk to the questura. */
export function JusticeScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const chosenTab = useUiStore((s) => s.justice.tab);
  const q = useSimQuery((c) => c.getJustice(), [snapshot]);
  const view = q.data;
  // Also while it loads, so the focus has somewhere to go.
  const tabs = openTabs(view ?? { security: null, fund: null });
  const tab = currentTab(chosenTab, tabs);
  const waiting = view ? waitingTrials(view.trials) : 0;
  const labelOf = (value: JusticeTab) => {
    const label = t(`justiceUi.tab.${value}`);
    return value === 'trials' && waiting > 0
      ? `${label} · ${t('justiceUi.tabWaiting', { waiting })}`
      : label;
  };
  return (
    <section className={styles.screen} aria-labelledby="justice-title">
      <div className={mstyles.header}>
        <h1 id="justice-title"><ScreenWord screen="justice" label={t('justice.title')} /></h1>
        <OptionGroup<JusticeTab>
          label={t('justiceUi.tabs')}
          value={tab}
          onChange={(next) => uiStore.setState((s) => ({ justice: { ...s.justice, tab: next } }))}
          options={tabs.map((value) => ({ value, label: labelOf(value), topic: TAB_TOPIC[value] }))}
        />
      </div>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={view !== null} retry={q.retry}>
        {view && (
          <Enter key={tab}>
            {tab === 'situation' && <SituationTab view={view} />}
            {tab === 'trials' && <TrialsTab view={view} />}
            {tab === 'group' && <GroupTab view={view} />}
          </Enter>
        )}
      </QueryView>
    </section>
  );
}
