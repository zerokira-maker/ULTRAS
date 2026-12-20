import { useTranslation } from 'react-i18next';
import { FocusButton } from '../components/FocusButton';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { QueryView } from './football/common';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';

/** The followed curva (sez. 13): groups, hegemony and relations between them. */
export function CurvaScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const actions = useGameActions();
  const q = useSimQuery((c) => Promise.all([c.getCurva(), c.getProtagonist()]), [snapshot]);
  const curva = q.data?.[0] ?? null;
  const level = q.data?.[1].level ?? 0;
  const names = new Map((curva?.groups ?? []).map((g) => [g.id, g.name]));
  return (
    <section className={styles.screen} aria-labelledby="curva-title">
      <h1 id="curva-title">{t('curvaUi.title')}</h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={curva !== null}>
        {curva && (
          <>
            <p className={styles.dim}>
              {t('curvaUi.aggregate', {
                numbers: curva.aggregate.numbers,
                respect: curva.aggregate.respect,
                axis: t(`ideology.axis.${curva.aggregate.ideology.axis}`),
              })}
            </p>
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
                      {t('curvaUi.column.ideology')}
                    </th>
                    <th scope="col" className={gstyles.left}>
                      {t('curvaUi.column.actions')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {curva.groups.map((g) => (
                    <tr key={g.id}>
                      <td className={gstyles.left}>
                        {g.name}
                        {g.hegemon && <span className={gstyles.badge}>{t('groupUi.hegemon')}</span>}
                        {g.own && <span className={gstyles.badge}>{t('curvaUi.yours')}</span>}
                      </td>
                      <td className={gstyles.left}>{g.leader?.name ?? '—'}</td>
                      <td>{g.size}</td>
                      <td>{g.respect}</td>
                      <td className={gstyles.left}>
                        {t('groupUi.ideology', {
                          axis: t(`ideology.axis.${g.ideology.axis}`),
                          intensity: g.ideology.intensity,
                        })}
                      </td>
                      <td className={gstyles.left}>
                        {g.detailed && (
                          <>
                            <FocusButton onPress={() => uiStore.getState().openGroup(g.id)}>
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
            <h2>{t('curvaUi.relationsTitle')}</h2>
            {curva.relations.length === 0 ? (
              <p className={styles.dim}>{t('curvaUi.noRelations')}</p>
            ) : (
              <ul className={styles.list} data-testid="curva-relations">
                {curva.relations.map((r) => (
                  <li key={`${r.a}|${r.b}`} className={styles.row}>
                    <span>
                      {names.get(r.a)} – {names.get(r.b)}
                    </span>
                    <span>
                      {t(`curva.relation.${r.type}`)} ({r.value})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </QueryView>
    </section>
  );
}
