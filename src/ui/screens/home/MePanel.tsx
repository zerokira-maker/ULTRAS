import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { Snapshot } from '@/core/snapshot';
import type { RoleOptionView } from '@/sim/career/views';
import { clubColors } from '../../art/ClubCrest';
import { treeColors } from '../../art/color';
import { Icon } from '../../art/icons';
import { roleIcon } from '../../art/iconMap';
import { PersonFace } from '../../art/PersonFace';
import { FocusButton } from '../../components/FocusButton';
import { GroupCash, OwnMoney } from '../../components/Money';
import { useRequirements } from '../../guide/RoleSheet';
import { useSimQuery } from '../../sim/useSimQuery';
import { uiStore } from '../../uiStore';
import { isNear, lacks, nextStep, stateOf } from '../career/logic';
import { RoleTile } from '../career/RoleTile';
import { opensFrom } from '../career/treeLines';
import styles from '../screens.module.css';
import hstyles from './home.module.css';

function NextStep({ role }: { role: RoleOptionView }) {
  const { t } = useTranslation();
  const total = useRequirements(role.roleId).length;
  const missing = lacks(role);
  const met = total - missing.length;
  const near = isNear(role, total);
  const what = missing.map((b) => t(`careerScreen.lack.${b}`)).join(', ');
  return (
    <div className={hstyles.step} data-testid="next-step">
      <RoleTile roleId={role.roleId} state={near ? 'near' : stateOf(role)} met={met} total={total} />
      <div>
        <span className={styles.dim}>{t('homeExt.nextStep')}</span>
        <strong>{t(`role.${role.roleId}.name`)}</strong>
        <span className={styles.dim}>
          {near ? `${t('careerScreen.state.near', { met, total })} · ` : ''}
          {t(`careerScreen.state.${stateOf(role)}`, { what })}
        </span>
      </div>
    </div>
  );
}

/** Who he is, and the next step of the tree of the roles. */
export function MePanel({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const me = snapshot.protagonist;
  const roleId = me.roleId ?? 'occasional-fan';
  const q = useSimQuery((c) => c.getCareerOptions(), [snapshot]);
  const next = q.data ? nextStep(q.data.roles, opensFrom(roleId)) : null;
  return (
    <div className={styles.panel} style={treeColors(clubColors(snapshot.followedClub.id)) as CSSProperties} data-testid="me">
      <div className={hstyles.me}>
        <PersonFace person={me} size={88} />
        <div>
          <h2>{me.name}</h2>
          <p>
            <Icon name={roleIcon(roleId)} inline />
            {t(`role.${roleId}.name`)}
          </p>
          <p className={hstyles.money}>
            <OwnMoney text={(amount) => t('homeExt.personalMoney', { amount })} />
          </p>
          <p className={hstyles.money}>
            <GroupCash text={(amount) => t('app.treasury', { amount })} />
          </p>
        </div>
      </div>
      {next && <NextStep role={next} />}
      <div className={styles.actions}>
        <FocusButton
          focusKey="home-tree"
          onPress={() => {
            uiStore.setState({ careerTab: 'roles' });
            uiStore.getState().setScreen('career');
          }}
        >
          {t('homeExt.openTree')}
        </FocusButton>
      </div>
    </div>
  );
}
