import { useTranslation } from 'react-i18next';
import type { CurvaTrendView } from '@/sim/curva/views';
import type { CurvaGroupRowView } from '@/sim/group/views';
import { FocusButton } from '../../components/FocusButton';
import { CellChange } from '../../components/Figure';
import { SortHeader, TableBox, useSort } from '../../components/Table';
import type { SortColumns } from '../../components/sorting';
import { Tone } from '../../components/Tone';
import { FactWord } from '../../guide/Words';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { TREND_ARROW, trendDelta } from './logic';
import gstyles from '../group/group.module.css';
import cstyles from './curva.module.css';
import { GroupPatch } from '../../art/GroupPatch';

export const openFocusKey = (groupId: string) => `curva-open-${groupId}`;

function Trend({ trend }: { trend: CurvaTrendView | undefined }) {
  const { t } = useTranslation();
  const phase = trend?.phase ?? null;
  const delta = trendDelta(trend);
  if (!phase && !delta) return <>—</>;
  return (
    <>
      {phase && (
        <>
          <span aria-hidden="true">{TREND_ARROW[phase.kind]} </span>
          {t(`curva.phase.${phase.kind}`)}
          {phase.cause && <span className={cstyles.sub}>{t(`curva.cause.${phase.cause}`)}</span>}
        </>
      )}
      {delta && <span className={cstyles.sub}>{t('curvaUi.trend.delta', delta)}</span>}
    </>
  );
}

type SortKey = 'group' | 'leader' | 'size' | 'respect';
const COLUMNS: SortColumns<CurvaGroupRowView, SortKey> = {
  group: { value: (g) => g.name, dir: 'asc' },
  leader: { value: (g) => g.leader?.name ?? null, dir: 'asc' },
  size: { value: (g) => g.size, dir: 'desc' },
  respect: { value: (g) => g.respect, dir: 'desc' },
};

/** Groups of the curva: who leads, how strong they are and where they are heading. */
export function GroupsTable({
  groups,
  trends,
  level,
}: {
  groups: CurvaGroupRowView[];
  trends: CurvaTrendView[];
  /** Level of the protagonist: outside the groups he can still frequent another one. */
  level: number;
}) {
  const { t } = useTranslation();
  const { sorted, head } = useSort(groups, COLUMNS);
  const busy = useGameStore((s) => s.busy);
  const actions = useGameActions();
  return (
    <TableBox>
      <table className={gstyles.dense} data-testid="curva-table">
        <thead>
          <tr>
            <SortHeader label={t('curvaUi.column.group')} {...head('group')} className={gstyles.left} />
            <SortHeader label={t('curvaUi.column.leader')} {...head('leader')} topic="word.curva.leader" className={gstyles.left} />
            <SortHeader label={t('curvaUi.column.size')} {...head('size')} topic="word.curva.size" />
            <SortHeader label={t('curvaUi.column.respect')} {...head('respect')} topic="stat.groupRespect" />
            <th scope="col" className={gstyles.left}>
              <FactWord topic="word.curva.trend" label={t('curvaUi.column.trend')} />
            </th>
            <th scope="col" className={gstyles.left}>
              <FactWord topic="word.group.orientation" label={t('curvaUi.column.ideology')} />
            </th>
            <th scope="col" className={gstyles.left}>
              {t('curvaUi.column.actions')}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((g) => (
            <tr key={g.id}>
              <td className={`${gstyles.left} ${cstyles.wrap}`}>
                <GroupPatch id={g.id} name={g.name} inline />
                {g.name} {g.hegemon && <span className={gstyles.badge}>{t('groupUi.hegemon')}</span>}{' '}
                {g.own && <span className={gstyles.badge}>{t('curvaUi.yours')}</span>}
              </td>
              <td className={`${gstyles.left} ${cstyles.wrap}`}>{g.leader?.name ?? '—'}</td>
              <td>{g.size}</td>
              <td>
                <CellChange id={`curva:${g.id}:respect`} value={g.respect} better={g.own ? 'higher' : 'neither'}>
                  <Tone value={g.respect} />
                </CellChange>
              </td>
              <td className={`${gstyles.left} ${cstyles.wrap} ${cstyles.trend}`}>
                <Trend trend={trends.find((x) => x.groupId === g.id)} />
              </td>
              <td className={`${gstyles.left} ${cstyles.wrap}`}>
                {t('groupUi.ideology', {
                  axis: t(`ideology.axis.${g.ideology.axis}`),
                  intensity: g.ideology.intensity,
                })}
              </td>
              <td className={`${gstyles.left} ${cstyles.actions}`}>
                {g.detailed && (
                  <>
                    <FocusButton focusKey={openFocusKey(g.id)} onPress={() => uiStore.getState().openGroup(g.id)}>
                      {t('curvaUi.open')}
                    </FocusButton>
                    {level === 0 && !g.own && (
                      <FocusButton
                        disabled={busy}
                        onPress={() => void actions.dispatch({ type: 'switchGroup', groupId: g.id })}
                      >
                        {t('curvaUi.frequent')}
                      </FocusButton>
                    )}
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableBox>
  );
}
