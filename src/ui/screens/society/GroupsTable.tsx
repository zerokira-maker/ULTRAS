import { useTranslation } from 'react-i18next';
import type { GroupStandingView } from '@/sim/club/views';
import { relationBand } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import gstyles from '../group/group.module.css';

/** How the other groups of the curva stand with the club. */
export function GroupsTable({ groups }: { groups: GroupStandingView[] }) {
  const { t } = useTranslation();
  if (groups.length === 0) return null;
  return (
    <section className={styles.panel} aria-labelledby="society-groups-title">
      <h2 id="society-groups-title">{t('clubUi.relation.groupsTitle')}</h2>
      <table className={gstyles.dense} data-testid="society-groups">
        <thead>
          <tr>
            <th scope="col" className={gstyles.left}>
              {t('clubUi.relation.group')}
            </th>
            <th scope="col">{t('clubUi.relation.value')}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.groupId}>
              <td className={`${gstyles.left} ${cstyles.wrap}`}>{g.name}</td>
              <td>
                {t(`clubUi.relation.band.${relationBand(g.relation)}`)} ({g.relation})
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
