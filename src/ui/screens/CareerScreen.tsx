import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import { formatCurrency } from '../format';
import type { Topic } from '../guide/rules';
import { FactWord, ScreenWord } from '../guide/Words';
import { QueryView, Tabs } from './football/common';
import { RoleTree } from './career/RoleTree';
import { MatchPlanList } from './MatchPlanList';
import { CareerGoals } from './goals/CareerGoals';
import { useLanguage } from './shared';
import { uiStore } from '../uiStore';
import styles from './screens.module.css';

const TABS = ['now', 'roles'] as const;
type Tab = (typeof TABS)[number];
const STAND_TOPIC: Readonly<Record<string, Topic>> = {
  'other-sector': 'word.career.standOther',
  'curva-side': 'word.career.standSide',
  'curva-core': 'word.career.standCore',
};

/** What a habit makes grow and what it costs, said before choosing it. */
function GainCost({ gains, costs }: { gains: (string | false)[]; costs: (string | false)[] }) {
  const { t } = useTranslation();
  const text = (list: (string | false)[]) => list.filter(Boolean).join(', ') || t('gainUi.nothing');
  return (
    <dl className={styles.gain}>
      <dt>{t('gainUi.up')}</dt>
      <dd>{text(gains)}</dd>
      <dt>{t('gainUi.cost')}</dt>
      <dd>{text(costs)}</dd>
    </dl>
  );
}

/** What he can do these days, and the roles: where he is, what he can reach, what is missing (sez. 9). */
export function CareerScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const q = useSimQuery((c) => c.getCareerOptions(), [snapshot]);
  const [tab, setTab] = useState<Tab>(() => uiStore.getState().careerTab);
  // Asked for once: the next time the screen opens on what he can do now.
  useEffect(() => uiStore.setState({ careerTab: 'now' }), []);
  const o = q.data;
  const held = o?.roles.filter((r) => r.current).reverse() ?? [];
  const [role = '', second] = held.map((r) => t(`role.${r.roleId}.name`));
  const where = t(second ? 'careerScreen.whereTwo' : 'careerScreen.where', { role, second, level: held[0]?.level ?? 0 });

  return (
    <section className={styles.screen} aria-labelledby="career-title">
      <h1 id="career-title"><ScreenWord screen="career" label={t('careerScreen.title')} /></h1>
      {o && <p>{where}</p>}
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={o !== null} retry={q.retry}>
        {o && (
          <Tabs
            label={t('careerScreen.tabs.label')}
            value={tab}
            onChange={setTab}
            options={TABS.map((v) => ({ value: v, label: t(`careerScreen.tabs.${v}`), topic: `word.career.${v}` }))}
          />
        )}
        {o && tab === 'roles' && <RoleTree view={o} />}
        {o && tab === 'now' && (
          <>
            <div className={styles.grid}>
              <div className={styles.panel}>
                <h2><FactWord topic="word.career.ticket" label={t('careerScreen.seasonTicket')} /></h2>
                <p>
                  {o.seasonTicket.owned
                    ? t('careerScreen.ticketOwned', { season: o.seasonTicket.season })
                    : o.seasonTicket.open
                      ? t('careerScreen.ticketOpen', { price: formatCurrency(o.seasonTicket.price, language) })
                      : t('careerScreen.ticketClosed')}
                </p>
                <div className={styles.actions}>
                  <FocusButton
                    variant="primary"
                    disabled={busy || o.seasonTicket.owned || !o.seasonTicket.open}
                    onPress={() => void actions.dispatch({ type: 'buySeasonTicket' })}
                  >
                    {t('careerScreen.buyTicket')}
                  </FocusButton>
                </div>
              </div>
              <div className={styles.panel}>
                <h2><FactWord topic="word.career.stand" label={t('careerScreen.standPosition')} /></h2>
                <OptionGroup
                  label={t('careerScreen.standPosition')}
                  value={o.standPosition}
                  onChange={(position) => void actions.dispatch({ type: 'setStandPosition', position })}
                  options={o.standPositions.map((p) => ({ value: p, label: t(`career.stand.${p}`), topic: STAND_TOPIC[p] }))}
                />
                <ul className={styles.list} data-testid="stand-gain">
                  {o.stands.map((s) => (
                    <li key={s.position}>
                      <strong>{t(`career.stand.${s.position}`)}</strong>
                      <GainCost
                        gains={[
                          s.respect > 0 && t('gainUi.respect'),
                          s.relation > 0 && t('gainUi.relation'),
                          ...s.raises.map((a) => t(`attribute.${a}`)),
                        ]}
                        costs={[s.heat > 0 && t('gainUi.heat')]}
                      />
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.panel}>
                <h2><FactWord topic="word.career.hub" label={t('careerScreen.hub')} /></h2>
                {(!o.hub.available || o.hub.visitedToday) && (
                  <p className={styles.dim}>{t(o.hub.available ? 'error.career.hubVisited' : 'error.career.noHub')}</p>
                )}
                {o.joining && !o.joining.known && (
                  <p>{t('joinUi.progress', { visits: o.joining.visits, needed: o.joining.visitsNeeded })}</p>
                )}
                <div className={styles.actions}>
                  <FocusButton
                    disabled={busy || !o.hub.available || o.hub.visitedToday}
                    onPress={() => void actions.dispatch({ type: 'visitHub' })}
                  >
                    {t('careerScreen.visitHub')}
                  </FocusButton>
                </div>
                {o.hub.available && (
                  <GainCost
                    gains={[t('gainUi.relation'), ...o.hub.raises.map((a) => t(`attribute.${a}`))]}
                    costs={[formatCurrency(o.hub.cost, language)]}
                  />
                )}
              </div>
            </div>
            <CareerGoals />
            <div className={styles.panel}>
              <h2><FactWord topic="word.home.matches" label={t('careerScreen.matches')} /></h2>
              <MatchPlanList limit={6} />
            </div>
          </>
        )}
      </QueryView>
    </section>
  );
}
