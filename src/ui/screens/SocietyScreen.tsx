import { useTranslation } from 'react-i18next';
import { FocusButton } from '../components/FocusButton';
import { FocusRegion } from '../components/FocusRegion';
import { ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { useGameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import type { ClubAffairsView } from '@/sim/club/views';
import { whoCan } from '../guide/rules';
import { GROUP_CAN_KEY, GroupCan, type GroupPower } from './group/GroupCan';
import { QueryView } from './football/common';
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
import { ClubCrest } from '../art/ClubCrest';

/** The followed club as the curva deals with it (sez. 15): people, requests, campaign, closed sector, sanctions. */
export function SocietyScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getClubAffairs(), [snapshot]);
  const view = q.data;
  const powers = (v: ClubAffairsView): GroupPower[] => [
    ...(v.speaks
      ? []
      : [
          ...v.requests
            .filter((r) => r.state === null)
            .map((r) => ({
              id: r.kind,
              name: t(`society.request.${r.kind}.name`),
              hint: t(`society.request.${r.kind}.hint`),
              roles: whoCan('club'),
            })),
          { id: 'talk', name: t('clubUi.talk.name'), hint: t('clubUi.talk.hint'), roles: whoCan('club') },
        ]),
    ...(v.leads || v.campaign.current
      ? []
      : [{ id: 'campaign', name: t('clubUi.campaign.title'), hint: t('clubUi.campaign.about'), roles: ['group-leader'] }]),
  ];
  return (
    <section className={styles.screen} aria-labelledby="society-title">
      <div className={styles.header}>
        {view && <ClubCrest id={view.club.id} size={44} />}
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
              preferredChildFocusKey={view.closure ? CLOSURE_FOCUS_KEY : view.speaks ? REQUESTS_FOCUS_KEY : GROUP_CAN_KEY}
            >
              <div className={cstyles.column}>
                {view.closure && (
                  <Closure closure={view.closure} leads={view.leads} today={snapshot?.date ?? ''} />
                )}
                {(view.speaks || view.requests.some((r) => r.state !== null)) && <Requests view={view} />}
                {(view.leads || view.campaign.current) && <Campaign view={view} />}
                <GroupCan powers={powers(view)} />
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
