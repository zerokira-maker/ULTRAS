import { useTranslation } from 'react-i18next';
import type { CurvaTrendView } from '@/sim/curva/views';
import type { CurvaGroupRowView } from '@/sim/group/views';
import { FocusButton } from '../../components/FocusButton';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { TREND_ARROW, trendDelta } from './logic';
import gstyles from '../group/group.module.css';
import cstyles from './curva.module.css';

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
  const busy = useGameStore((s) => s.busy);
  const actions = useGameActions();
  return (
    <div className={gstyles.tableWrap}>
      <table className={gstyles.dense} data-testid="curva-table">
        <thead>
          <tr>
            <th scope="col" className={gstyles.left}>
              {t('curvaUi.column.group')}
            </th>
            <th scope="col" className={gstyles.left}>
              {t('curvaUi.column.leader')}
            </th>
            <th scope="col">{t('curvaUi.column.size')}</th>
            <th scope="col">{t('curvaUi.column.respect')}</th>
            <th scope="col" className={gstyles.left}>
              {t('curvaUi.column.trend')}
            </th>
            <th scope="col" className={gstyles.left}>
              {t('curvaUi.column.ideology')}
            </th>
            <th scope="col" className={gstyles.left}>
              {t('curvaUi.column.actions')}
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.id}>
              <td className={`${gstyles.left} ${cstyles.wrap}`}>
                {g.name} {g.hegemon && <span className={gstyles.badge}>{t('groupUi.hegemon')}</span>}{' '}
                {g.own && <span className={gstyles.badge}>{t('curvaUi.yours')}</span>}
              </td>
              <td className={`${gstyles.left} ${cstyles.wrap}`}>{g.leader?.name ?? '—'}</td>
              <td>{g.size}</td>
              <td>{g.respect}</td>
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
    </div>
  );
}
