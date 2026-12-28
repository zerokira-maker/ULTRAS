import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RoleOptionView } from '@/sim/career/views';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import { formatCurrency } from '../format';
import { QueryView } from './football/common';
import { canApply, groupRolesByLevel, visibleRoles } from './career/logic';
import { MatchPlanList } from './MatchPlanList';
import { CareerGoals } from './goals/CareerGoals';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';

function RoleRow({ role }: { role: RoleOptionView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const name = t(`role.${role.roleId}.name`);
  const blocked = role.blockers.filter((b) => b !== 'alreadyHeld' && b !== 'pending');
  return (
    <li className={cstyles.roleRow} data-testid="role-row">
      <div className={cstyles.roleInfo}>
        <strong>{name}</strong>
        {role.held && <span className={styles.dim}>{t('careerScreen.held')}</span>}
        {role.applied && <span className={styles.dim}>{t('careerScreen.applied')}</span>}
        {!role.held && !role.applied && role.chance && (
          <span className={styles.dim}>{t('careerScreen.chance', { chance: t(`careerScreen.chanceLevel.${role.chance}`) })}</span>
        )}
        {!role.held && blocked.length > 0 && (
          <span className={styles.dim}>{blocked.map((b) => t(`error.career.${b}`)).join(' ')}</span>
        )}
      </div>
      <div className={styles.actions}>
        {role.held && (
          <FocusButton
            variant="danger"
            disabled={busy}
            aria-label={t('careerScreen.resignFor', { role: name })}
            onPress={() => void actions.dispatch({ type: 'resignRole', roleId: role.roleId })}
          >
            {t('careerScreen.resign')}
          </FocusButton>
        )}
        {role.applied && (
          <FocusButton
            disabled={busy}
            aria-label={t('careerScreen.withdrawFor', { role: name })}
            onPress={() => void actions.dispatch({ type: 'withdrawApplication', roleId: role.roleId })}
          >
            {t('careerScreen.withdraw')}
          </FocusButton>
        )}
        {!role.held && !role.applied && (
          <FocusButton
            variant="primary"
            disabled={busy || !canApply(role)}
            aria-label={t('careerScreen.applyFor', { role: name })}
            onPress={() => void actions.dispatch({ type: 'applyForRole', roleId: role.roleId })}
          >
            {t('careerScreen.apply')}
          </FocusButton>
        )}
      </div>
    </li>
  );
}

export function CareerScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const q = useSimQuery((c) => c.getCareerOptions(), [snapshot]);
  const [showAll, setShowAll] = useState(false);
  const o = q.data;

  return (
    <section className={styles.screen} aria-labelledby="career-title">
      <h1 id="career-title">{t('careerScreen.title')}</h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={o !== null} retry={q.retry}>
        {o && (
          <>
            <div className={styles.grid}>
              <div className={styles.panel}>
                <h2>{t('careerScreen.seasonTicket')}</h2>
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
                <h2>{t('careerScreen.standPosition')}</h2>
                <OptionGroup
                  label={t('careerScreen.standPosition')}
                  value={o.standPosition}
                  onChange={(position) => void actions.dispatch({ type: 'setStandPosition', position })}
                  options={o.standPositions.map((p) => ({ value: p, label: t(`career.stand.${p}`) }))}
                />
              </div>
              <div className={styles.panel}>
                <h2>{t('careerScreen.hub')}</h2>
                <p className={styles.dim}>
                  {!o.hub.available
                    ? t('error.career.noHub')
                    : o.hub.visitedToday
                      ? t('error.career.hubVisited')
                      : t('careerScreen.hubCost', { cost: formatCurrency(o.hub.cost, language) })}
                </p>
                <div className={styles.actions}>
                  <FocusButton
                    disabled={busy || !o.hub.available || o.hub.visitedToday}
                    onPress={() => void actions.dispatch({ type: 'visitHub' })}
                  >
                    {t('careerScreen.visitHub')}
                  </FocusButton>
                </div>
              </div>
            </div>
            <CareerGoals />
            <div className={styles.panel}>
              <h2>{t('careerScreen.matches')}</h2>
              <MatchPlanList limit={6} />
            </div>
            <div className={styles.panel}>
              <div className={styles.header}>
                <h2>{t('careerScreen.roles')}</h2>
                <FocusButton aria-pressed={showAll} selected={showAll} onPress={() => setShowAll(!showAll)}>
                  {t('careerScreen.showAll')}
                </FocusButton>
              </div>
              {groupRolesByLevel(visibleRoles(o.roles, showAll)).map((g) => (
                <section key={g.level} aria-label={t('careerScreen.levelLabel', { level: g.level })}>
                  <h3>{t('careerScreen.levelLabel', { level: g.level })}</h3>
                  <ul className={styles.list}>
                    {g.roles.map((r) => (
                      <RoleRow key={r.roleId} role={r} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </QueryView>
    </section>
  );
}
