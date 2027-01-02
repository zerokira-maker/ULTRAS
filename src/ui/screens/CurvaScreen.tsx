import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusRegion } from '../components/FocusRegion';
import { QueryView } from './football/common';
import { CommonDecisions, PLAN_FOCUS_KEY } from './curva/CommonDecisions';
import { GroupsTable, openFocusKey } from './curva/GroupsTable';
import { Movement } from './curva/Movement';
import { Relations } from './curva/Relations';
import { Story } from './curva/Story';
import { formatDate } from '../format';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './curva/curva.module.css';

/** The followed curva (sez. 13): groups and their trend, common decisions, national campaign, relations, story. */
export function CurvaScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery(
    (c) => Promise.all([c.getCurva(), c.getCurvaLife(), c.getProtagonist(), c.getMovement(), c.getVentures()]),
    [snapshot],
  );
  const [curva, life, protagonist, movement, ventures] = q.data ?? [];
  const names = new Map((curva?.groups ?? []).map((g) => [g.id, g.name]));
  const openKeys = (curva?.groups ?? []).map((g) => openFocusKey(g.id));
  return (
    <section className={styles.screen} aria-labelledby="curva-title">
      <h1 id="curva-title"><ScreenWord screen="curva" label={t('curvaUi.title')} /></h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={q.data !== null} retry={q.retry}>
        {curva && life && movement && (
          <>
            <p className={styles.dim}>
              {t('curvaUi.aggregate', {
                numbers: curva.aggregate.numbers,
                respect: curva.aggregate.respect,
                axis: t(`ideology.axis.${curva.aggregate.ideology.axis}`),
              })}
            </p>
            {ventures?.lostGround && <p className={styles.notice}>{t('ventureUi.lostGround', { date: formatDate(ventures.lostGround, language, false) })}</p>}
            {/* Two regions: the buttons of the table are above the story, and down would skip the decisions. */}
            <FocusRegion focusKey="curva-groups" className={cstyles.groups}>
              <GroupsTable groups={curva.groups} trends={life.trends} level={protagonist?.level ?? 0} />
            </FocusRegion>
            <FocusRegion focusKey="curva-life" className={cstyles.layout} preferredChildFocusKey={PLAN_FOCUS_KEY}>
              <div className={cstyles.column}>
                <CommonDecisions table={life.table} fallback={openKeys} />
                <Movement view={movement} fallback={[PLAN_FOCUS_KEY, ...openKeys]} />
                <Relations
                  relations={curva.relations}
                  mediations={life.mediations}
                  names={names}
                  voice={life.table.voice}
                  fallback={[PLAN_FOCUS_KEY, ...openKeys]}
                />
              </div>
              <Story story={life.story} />
            </FocusRegion>
          </>
        )}
      </QueryView>
    </section>
  );
}
