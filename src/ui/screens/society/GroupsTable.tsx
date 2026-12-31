import { useTranslation } from 'react-i18next';
import type { GroupStandingView } from '@/sim/club/views';
import { CellChange } from '../../components/Figure';
import { SortHeader, TableBox, useSort } from '../../components/Table';
import type { SortColumns } from '../../components/sorting';
import { Tone } from '../../components/Tone';
import { FactWord } from '../../guide/Words';
import { relationBand } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import gstyles from '../group/group.module.css';
import { GroupPatch } from '../../art/GroupPatch';

const COLUMNS: SortColumns<GroupStandingView, 'group' | 'value'> = {
  group: { value: (g) => g.name, dir: 'asc' },
  value: { value: (g) => g.relation, dir: 'desc' },
};

/** How the other groups of the curva stand with the club. */
export function GroupsTable({ groups }: { groups: GroupStandingView[] }) {
  const { t } = useTranslation();
  const { sorted, head } = useSort(groups, COLUMNS);
  if (groups.length === 0) return null;
  return (
    <section className={styles.panel} aria-labelledby="society-groups-title">
      <h2 id="society-groups-title">
        <FactWord topic="word.society.groups" label={t('clubUi.relation.groupsTitle')} />
      </h2>
      <TableBox>
        <table className={gstyles.dense} data-testid="society-groups">
          <thead>
            <tr>
              <SortHeader label={t('clubUi.relation.group')} {...head('group')} className={gstyles.left} />
              <SortHeader label={t('clubUi.relation.value')} {...head('value')} />
            </tr>
          </thead>
          <tbody>
            {sorted.map((g) => (
              <tr key={g.groupId}>
                <td className={`${gstyles.left} ${cstyles.wrap}`}><GroupPatch id={g.groupId} name={g.name} inline />{g.name}</td>
                <td>
                  <CellChange id={`club:${g.groupId}`} value={g.relation} better="neither">
                    <Tone value={g.relation} scale="relation" text={`${t(`clubUi.relation.band.${relationBand(g.relation)}`)} (${g.relation})`} />
                  </CellChange>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableBox>
    </section>
  );
}
