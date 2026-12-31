import { useTranslation } from 'react-i18next';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { useGameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import { QueryView, Swatch } from './football/common';
import { Campaign } from './society/Campaign';
import { CLOSURE_FOCUS_KEY, Closure } from './society/Closure';
import { GroupsTable } from './society/GroupsTable';
import { People } from './society/People';
import { REQUESTS_FOCUS_KEY, Requests } from './society/Requests';
import { Sanctions } from './society/Sanctions';
import { Story } from './society/Story';
import { splitStandings } from './society/logic';
import styles from './screens.module.css';
import cstyles from './curva/curva.module.css';
import sstyles from './society/society.module.css';

/** The followed club as the curva deals with it (sez. 15): people, requests, campaign, closed sector, sanctions. */
export function SocietyScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getClubAffairs(), [snapshot]);
  const view = q.data;
  return (
    <section className={styles.screen} aria-labelledby="society-title">
      <div className={styles.header}>
        {view && <Swatch club={view.club} />}
        <h1 id="society-title"><ScreenWord screen="society" label={t('clubUi.title')} /></h1>
        {view && <span className={styles.dim}>{view.club.name}</span>}
        <FocusButton focusKey="society-club" onPress={() => uiStore.getState().setScreen('club')}>
          {t('clubUi.clubPage')}
        </FocusButton>
      </div>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={view !== null} retry={q.retry}>
        {view && (
          <>
            <People view={view} />
            {/* From the top of the main column: by itself the library would start from the campaign, off screen. */}
            <FocusRegion
              focusKey="society-life"
              className={cstyles.layout}
              preferredChildFocusKey={view.closure ? CLOSURE_FOCUS_KEY : REQUESTS_FOCUS_KEY}
            >
              <div className={cstyles.column}>
                {view.closure && (
                  <Closure closure={view.closure} leads={view.leads} today={snapshot?.date ?? ''} />
                )}
                <Requests view={view} />
                <Campaign view={view} />
              </div>
              <div className={sstyles.side}>
                <GroupsTable groups={splitStandings(view.groups).others} />
                <Sanctions sanctions={view.sanctions} />
                <Story story={view.story} />
              </div>
            </FocusRegion>
          </>
        )}
      </QueryView>
    </section>
  );
}
