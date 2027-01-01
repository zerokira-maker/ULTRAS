import { memo, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { MemberRowView2 } from '@/sim/group/views';
import { FACTION_KINDS } from '@/sim/group/types';
import { FocusButton } from '../components/FocusButton';
import { FocusInput } from '../components/FocusInput';
import { Enter } from '../components/Enter';
import { CellChange } from '../components/Figure';
import { SortHeader, TableBox } from '../components/Table';
import { Tone } from '../components/Tone';
import { NameText } from '../components/NameLink';
import { OptionGroup } from '../components/OptionGroup';
import { useGameStore } from '../store/gameStore';
import { uiStore, useUiStore, type MembersTab } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import type { Topic } from '../guide/rules';
import { FactWord, ScreenWord } from '../guide/Words';
import { QueryView } from './football/common';
import { FormerMembers } from './group/FormerMembers';
import { MemberProfile } from './group/MemberProfile';
import { memberRowKey } from './group/useArrival';
import {
  MEMBER_SORT_DEFAULT_DIR,
  NO_FILTER,
  filterMembers,
  levelsOf,
  nextSort,
  sortMembers,
  type MemberFilter,
  type MemberSortKey,
  type SortState,
} from './group/logic';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';
import { PersonFace } from '../art/PersonFace';

const COLUMN_TOPIC: Partial<Record<MemberSortKey, Topic>> = {
  role: 'word.members.role',
  respect: 'stat.respect',
  morale: 'stat.morale',
  attachment: 'stat.attachment',
  availability: 'stat.availability',
  relation: 'stat.relation',
  years: 'word.members.years',
};

/** Dozens of them: drawn again only when its member changes, not with the filters or the card next to them. */
const MemberRow = memo(function MemberRow({ r, selected, own }: { r: MemberRowView2; selected: boolean; own: boolean }) {
  const { t } = useTranslation();
  return (
    <tr aria-selected={selected}>
      <td className={gstyles.left}>
        <FocusButton
          variant="nav"
          selected={selected}
          className={gstyles.nameButton}
          aria-current={selected ? 'true' : undefined}
          focusKey={memberRowKey(r.id)}
          onPress={() => uiStore.setState({ memberId: r.id, memberSought: true })}
        >
          <PersonFace person={r} size={32} />
          <NameText>{r.isProtagonist ? t('groupScreen.you', { name: r.name }) : r.name}</NameText>
        </FocusButton>
      </td>
      <td>{r.age}</td>
      <td className={`${gstyles.left} ${gstyles.wrap}`}>
        {r.roleId ? t(`role.${r.roleId}.name`) : '—'}
        {r.suspended ? ` · ${t('membersUi.suspendedShort')}` : ''}
        {r.injured ? ` · ${t('membersUi.injuredShort')}` : ''}
      </td>
      <td>
        <CellChange id={`member:${r.id}:respect`} value={r.respect} better={r.isProtagonist ? 'higher' : 'neither'}>
          <Tone value={r.respect} />
        </CellChange>
      </td>
      <td>
        <CellChange id={`member:${r.id}:morale`} value={r.morale} better={r.isProtagonist || own ? 'higher' : 'neither'}>
          <Tone value={r.morale} />
        </CellChange>
      </td>
      <td>
        <Tone value={r.attachment} />
      </td>
      <td>
        <Tone value={r.availability} />
      </td>
      <td>
        {r.isProtagonist ? (
          '—'
        ) : (
          <CellChange id={`member:${r.id}:relation`} value={r.relation} better="higher">
            {r.relation}
          </CellChange>
        )}
      </td>
      <td className={`${gstyles.left} ${gstyles.wrap}`}>{r.factionKind ? t(`faction.kind.${r.factionKind}`) : '—'}</td>
      <td>{r.yearsInGroup}</td>
    </tr>
  );
});

/** Sortable, filterable members table with the profile of the selected member (sez. 26.5). */
export function MembersScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const groupId = useUiStore((s) => s.groupId);
  const memberId = useUiStore((s) => s.memberId);
  const returnMessageId = useUiStore((s) => s.returnMessageId);
  const q = useSimQuery((c) => c.getMembersTable(groupId ?? undefined), [snapshot, groupId]);
  const tab = useUiStore((s) => s.membersTab);
  const former = useSimQuery((c) => c.getFormerMembers(groupId ?? undefined), [snapshot, groupId]);
  const [sort, setSort] = useState<SortState<MemberSortKey>>({ key: 'role', dir: 'desc' });
  const [filter, setFilter] = useState<MemberFilter>(NO_FILTER);
  const data = q.data;
  const rows = useMemo(
    () => (data ? sortMembers(filterMembers(data.rows, filter), sort) : []),
    [data, filter, sort],
  );
  const own = data?.rows.some((r) => r.isProtagonist) === true;
  const levels = useMemo(() => (data ? levelsOf(data.rows) : []), [data]);
  useEffect(() => {
    if (tab === 'current' && memberId === null && data?.rows[0])
      uiStore.setState({ memberId: data.rows[0].id });
  }, [data, memberId, tab]);
  const back = returnMessageId === null ? undefined : () => uiStore.getState().openMessage(returnMessageId);

  const header = (key: MemberSortKey, left = false) => (
    <SortHeader
      label={t(`membersUi.column.${key}`)}
      topic={COLUMN_TOPIC[key]}
      dir={sort.key === key ? sort.dir : null}
      onSort={() => setSort((s) => nextSort(s, key, MEMBER_SORT_DEFAULT_DIR[key]))}
      className={left ? gstyles.left : undefined}
    />
  );

  return (
    <section className={styles.screen} aria-labelledby="members-title">
      <h1 id="members-title">
        <ScreenWord screen="members" label={data ? t('membersUi.title', { group: data.groupName }) : t('nav.members')} />
      </h1>
      {former.data?.own && (
        <OptionGroup<MembersTab>
          label={t('membersUi.former.show')}
          value={tab}
          onChange={(v) => uiStore.setState({ membersTab: v, memberId: null, memberSought: false, returnMessageId: null })}
          options={[
            { value: 'current', label: t('membersUi.former.current') },
            { value: 'former', label: t('membersUi.former.former') },
          ]}
        />
      )}
      {tab === 'former' ? (
        <QueryView loading={former.loading} errorKey={former.errorKey} hasData={former.data !== null} retry={former.retry}>
          <Enter key="former">
            {former.data && <FormerMembers rows={former.data.rows} memberId={memberId} onBack={back} />}
          </Enter>
        </QueryView>
      ) : (
        <QueryView loading={q.loading} errorKey={q.errorKey} hasData={data !== null} retry={q.retry}>
          <div className={gstyles.filters}>
            <FocusInput
              focusKey="members-search"
              type="search"
              value={filter.query}
              placeholder={t('membersUi.search')}
              aria-label={t('membersUi.search')}
              onChange={(e) => setFilter({ ...filter, query: e.target.value })}
            />
            <OptionGroup<string>
              label={t('membersUi.filterLevel')}
              value={filter.level === null ? 'all' : String(filter.level)}
              onChange={(v) => setFilter({ ...filter, level: v === 'all' ? null : Number(v) })}
              options={[
                { value: 'all', label: t('membersUi.allLevels') },
                ...levels.map((l) => ({ value: String(l), label: t('membersUi.level', { level: l }) })),
              ]}
            />
            <OptionGroup<string>
              label={t('membersUi.filterFaction')}
              value={filter.faction ?? 'all'}
              onChange={(v) => setFilter({ ...filter, faction: v === 'all' ? null : v })}
              options={[
                { value: 'all', label: t('membersUi.allFactions') },
                ...FACTION_KINDS.map((k) => ({ value: k, label: t(`faction.kind.${k}`) })),
                { value: 'none', label: t('membersUi.noFaction') },
              ]}
            />
            <FocusButton
              selected={filter.onlyUnavailable}
              aria-pressed={filter.onlyUnavailable}
              onPress={() => setFilter({ ...filter, onlyUnavailable: !filter.onlyUnavailable })}
            >
              {t('membersUi.onlyUnavailable')}
            </FocusButton>
          </div>
          <p className={styles.dim}>
            {t('membersUi.count', { shown: rows.length, total: data?.rows.length ?? 0 })}
          </p>
          {rows.length === 0 ? (
            <div className={styles.panel} data-testid="members-empty">
              <p>{t('membersUi.noMatch')}</p>
              <div className={styles.actions}>
                <FocusButton
                  onPress={() => {
                    setFilter(NO_FILTER);
                    void setFocus('members-search');
                  }}
                >
                  {t('membersUi.clearFilters')}
                </FocusButton>
              </div>
            </div>
          ) : (
            <TableBox>
              <table className={`${gstyles.dense} ${gstyles.members}`} data-testid="members-table">
                <thead>
                  <tr>
                    {header('name', true)}
                    {header('age')}
                    {header('role', true)}
                    {header('respect')}
                    {header('morale')}
                    {header('attachment')}
                    {header('availability')}
                    {header('relation')}
                    <th scope="col" className={gstyles.left}>
                      <FactWord topic="word.members.faction" label={t('membersUi.faction')} />
                    </th>
                    {header('years')}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <MemberRow key={r.id} r={r} selected={r.id === memberId} own={own} />
                  ))}
                </tbody>
              </table>
            </TableBox>
          )}
          {memberId && <MemberProfile memberId={memberId} onBack={back} />}
        </QueryView>
      )}
    </section>
  );
}
