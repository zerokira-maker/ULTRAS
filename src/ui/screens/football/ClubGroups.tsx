import { useTranslation } from 'react-i18next';
import type { ClubGroupView } from '@/sim/curva/queries';
import { Patch } from '../../art/Patch';
import { NameLink } from '../../components/NameLink';
import { TableBox } from '../../components/Table';
import { Tone } from '../../components/Tone';
import { FactWord } from '../../guide/Words';
import { uiStore } from '../../uiStore';
import { FocusRow } from '../justice/Parts';
import styles from '../screens.module.css';
import fstyles from './football.module.css';

export const groupRowKey = (id: string): string => `club-group-${id}`;

/** The two colours of a group, always with a border: some are close to the background. */
function Colours({ colors }: { colors: readonly [string, string] }) {
  return (
    <span className={fstyles.swatches} aria-hidden="true">
      {colors.map((c, i) => (
        <span key={i} style={{ background: c }} />
      ))}
    </span>
  );
}

/** The groups of the curva of a club, the one that leads first. `marked`: the one looked for. */
export function ClubGroups({ groups, marked }: { groups: ClubGroupView[]; marked?: string | null }) {
  const { t } = useTranslation();
  return (
    <div className={styles.panel} data-testid="club-groups">
      <h2>
        <FactWord topic="word.club.groups" label={t('club.groups')} />
      </h2>
      {groups.length === 0 ? (
        <p className={styles.dim}>{t('club.noGroups')}</p>
      ) : (
        <TableBox>
          <table className={fstyles.dense}>
            <thead>
              <tr>
                <th scope="col" className={fstyles.left}>{t('club.groupColumn.name')}</th>
                <th scope="col">{t('club.groupColumn.founded')}</th>
                <th scope="col">{t('club.groupColumn.colors')}</th>
                <th scope="col">{t('club.groupColumn.size')}</th>
                <th scope="col"><FactWord topic="stat.groupRespect" label={t('club.groupColumn.respect')} /></th>
                <th scope="col"><FactWord topic="stat.reputation" label={t('club.groupColumn.reputation')} /></th>
                <th scope="col" className={fstyles.left}>
                  <FactWord topic="word.group.orientation" label={t('club.groupColumn.ideology')} />
                </th>
                <th scope="col" className={fstyles.left}>
                  <FactWord topic="word.club.banner" label={t('club.groupColumn.banner')} />
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <FocusRow key={g.id} focusKey={groupRowKey(g.id)} marked={g.id === marked}>
                  <td className={fstyles.left}>
                    <span className={fstyles.groupName}>
                      <Patch id={g.id} name={g.name} colors={g.colors} size={28} />
                      {g.detailed ? (
                        <NameLink onPress={() => uiStore.getState().openGroup(g.id)}>{g.name}</NameLink>
                      ) : g.hegemon ? (
                        <strong>{g.name}</strong>
                      ) : (
                        g.name
                      )}
                      {g.hegemon && <span className={fstyles.nextMark}>{t('club.leads')}</span>}
                    </span>
                  </td>
                  <td>{g.founded}</td>
                  <td><Colours colors={g.colors} /></td>
                  <td>{g.size}</td>
                  <td><Tone value={g.respect} /></td>
                  <td><Tone value={g.reputation} /></td>
                  <td className={fstyles.left}>
                    {t('groupUi.ideology', { axis: t(`ideology.axis.${g.ideology.axis}`), intensity: g.ideology.intensity })}
                  </td>
                  <td className={fstyles.left}>{t(g.bannerHeld ? 'club.bannerHeld' : 'club.bannerLost')}</td>
                </FocusRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      )}
    </div>
  );
}
