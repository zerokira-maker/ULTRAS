import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import type { OrgRoleView } from '@/sim/group/views';
import { FocusButton } from '../components/FocusButton';
import { NameText } from '../components/NameLink';
import { FactWord, RoleWord, ScreenWord } from '../guide/Words';
import { useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { QueryView } from './football/common';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';
import { Icon } from '../art/icons';
import { roleIcon } from '../art/iconMap';
import { PersonFace } from '../art/PersonFace';

function RoleRow({ r, groupId }: { r: OrgRoleView; groupId: string }) {
  const { t } = useTranslation();
  return (
    <li className={styles.row} data-testid="org-role">
      <span>
        <Icon name={roleIcon(r.roleId)} size={24} inline />
        <strong>
          <RoleWord roleId={r.roleId} />
        </strong>
        <span className={styles.dim}>
          {' '}
          · {r.capacity === null ? t('orgUi.unlimited') : t('orgUi.slots', { held: r.holders.length, capacity: r.capacity })}
          {r.curvaScope ? ` · ${t('orgUi.curvaScope')}` : ''}
        </span>
      </span>
      <span className={styles.actions}>
        {r.holders.map((h) => (
          <FocusButton key={h.id} variant="nav" onPress={() => uiStore.getState().openMember(h.id, groupId)}>
            <PersonFace person={h} size={32} />
            <NameText>{h.name}</NameText>
          </FocusButton>
        ))}
        {r.vacant > 0 && <span className={gstyles.vacant}>{t('orgUi.vacant', { n: r.vacant })}</span>}
      </span>
    </li>
  );
}

/** Organigram (sez. 9, 26): roles by level with holders and vacancies. */
export function OrgChartScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const groupId = useUiStore((s) => s.groupId);
  const q = useSimQuery((c) => c.getOrgChart(groupId ?? undefined), [snapshot, groupId]);
  const chart = q.data;
  const levels = chart ? [...new Set(chart.roles.map((r) => r.level))].sort((a, b) => b - a) : [];
  return (
    <section className={styles.screen} aria-labelledby="org-title">
      <h1 id="org-title">
        <ScreenWord screen="orgchart" label={chart ? t('orgUi.title', { group: chart.groupName }) : t('nav.orgchart')} />
      </h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={chart !== null} retry={q.retry}>
        {chart &&
          levels.map((level) => (
            <Fragment key={level}>
              <h2 className={gstyles.levelHeading}>
                <FactWord topic={`level.${level}`} label={t('orgUi.level', { level })} />
              </h2>
              <ul className={styles.list}>
                {chart.roles
                  .filter((r) => r.level === level)
                  .map((r) => (
                    <RoleRow key={r.roleId} r={r} groupId={chart.groupId} />
                  ))}
              </ul>
            </Fragment>
          ))}
      </QueryView>
    </section>
  );
}
