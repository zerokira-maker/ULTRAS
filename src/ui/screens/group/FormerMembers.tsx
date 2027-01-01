import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { FormerMemberView } from '@/sim/group/views';
import { FocusButton } from '../../components/FocusButton';
import { NameText } from '../../components/NameLink';
import { SortHeader, TableBox, useSort } from '../../components/Table';
import type { SortColumns } from '../../components/sorting';
import { formatDate } from '../../format';
import { uiStore } from '../../uiStore';
import { useLanguage } from '../shared';
import { AttributeSections } from './AttributeSections';
import { CardTop } from './CardTop';
import { memberRowKey, useArrival } from './useArrival';
import styles from '../screens.module.css';
import cstyles from '../career/career.module.css';
import gstyles from './group.module.css';

/** The card as it was on the day they left. */
function FormerCard({ m, chosen, onBack }: { m: FormerMemberView; chosen: boolean; onBack?: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const ref = useArrival(chosen);
  const stats: [string, string | number][] = [
    [t('profile.respect'), m.respect],
    [t('groupScreen.relation'), m.relation],
    [t('profile.morale'), m.morale],
    [t('membersUi.attachment'), m.attachment],
    [t('membersUi.availability'), m.availability],
    [t('profile.fitness'), m.condition],
    [t('membersUi.column.years'), m.yearsInGroup],
    [
      t('groupUi.ideologyLabel'),
      t('groupUi.ideology', { axis: t(`ideology.axis.${m.ideology.axis}`), intensity: m.ideology.intensity }),
    ],
  ];
  return (
    <article ref={ref} className={styles.panel} aria-live="polite" data-testid="former-profile">
      <CardTop memberId={m.memberId} onBack={onBack} />
      <h2>{m.name}</h2>
      <p className={styles.dim}>
        {t('profile.ageLine', { age: m.age })} ·{' '}
        {m.roles.length > 0 ? m.roles.map((r) => t(`role.${r}.name`)).join(', ') : '—'}
        {m.historic ? ` · ${t('membersUi.historic')}` : ''}
      </p>
      <p data-testid="former-exit">
        {t('membersUi.former.left', {
          date: formatDate(m.leftOn, language, false),
          reason: t(`member.leftReason.${m.reason}`),
        })}
        {m.toGroupName ? ` · ${t('membersUi.former.movedTo', { group: m.toGroupName })}` : ''}
      </p>
      <p className={styles.dim}>{t('membersUi.former.frozen')}</p>
      <dl className={cstyles.stats}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <AttributeSections attributes={m.attributes} hidden={m.hidden} />
    </article>
  );
}

type SortKey = 'name' | 'age' | 'role' | 'date' | 'reason';
const columnsOf = (t: TFunction): SortColumns<FormerMemberView, SortKey> => ({
  name: { value: (r) => r.name, dir: 'asc' },
  age: { value: (r) => r.age, dir: 'desc' },
  role: { value: (r) => (r.roles[0] ? t(`role.${r.roles[0]}.name`) : null), dir: 'asc' },
  date: { value: (r) => r.leftOn, dir: 'desc' },
  reason: { value: (r) => t(`member.leftReason.${r.reason}`), dir: 'asc' },
});

/** Who left the group: latest first, with the card of the selected one. */
export function FormerMembers({
  rows,
  memberId,
  onBack,
}: {
  rows: FormerMemberView[];
  memberId: string | null;
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { sorted, head } = useSort(rows, useMemo(() => columnsOf(t), [t]), { key: 'date', dir: 'desc' });
  const selected = rows.find((r) => r.memberId === memberId) ?? rows[0];
  if (!selected) return <p className={styles.dim}>{t('membersUi.former.none')}</p>;
  return (
    <>
      <TableBox>
        <table className={gstyles.dense} data-testid="former-table">
          <thead>
            <tr>
              <SortHeader label={t('membersUi.column.name')} {...head('name')} className={gstyles.left} />
              <SortHeader label={t('membersUi.column.age')} {...head('age')} />
              <SortHeader label={t('membersUi.column.role')} {...head('role')} className={gstyles.left} />
              <SortHeader label={t('membersUi.former.date')} {...head('date')} className={gstyles.left} />
              <SortHeader label={t('membersUi.former.reason')} {...head('reason')} className={gstyles.left} />
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const on = r.memberId === selected.memberId;
              return (
                <tr key={r.memberId} aria-selected={on}>
                  <td className={gstyles.left}>
                    <FocusButton
                      variant="nav"
                      selected={on}
                      className={gstyles.nameButton}
                      aria-current={on ? 'true' : undefined}
                      focusKey={memberRowKey(r.memberId)}
                      onPress={() => uiStore.setState({ memberId: r.memberId, memberSought: true })}
                    >
                      <NameText>{r.name}</NameText>
                    </FocusButton>
                  </td>
                  <td>{r.age}</td>
                  <td className={gstyles.left}>{r.roles[0] ? t(`role.${r.roles[0]}.name`) : '—'}</td>
                  <td className={gstyles.left}>{formatDate(r.leftOn, language, false)}</td>
                  <td className={gstyles.left}>{t(`member.leftReason.${r.reason}`)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableBox>
      <FormerCard m={selected} chosen={selected.memberId === memberId} onBack={selected.memberId === memberId ? onBack : undefined} />
    </>
  );
}
