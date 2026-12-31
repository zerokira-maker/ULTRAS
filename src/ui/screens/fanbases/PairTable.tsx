import { useTranslation } from 'react-i18next';
import type { FanbasePairView, FanbaseSideView } from '@/sim/rivals/views';
import { RIVALRY_TYPES } from '@/sim/rivals/types';
import { FocusButton } from '../../components/FocusButton';
import { CellChange } from '../../components/Figure';
import { NameText } from '../../components/NameLink';
import { SortHeader, TableBox, useSort } from '../../components/Table';
import type { SortColumns } from '../../components/sorting';
import { Tone } from '../../components/Tone';
import { formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useLanguage } from '../shared';
import { lastEpisode, type FanbasesScope } from './logic';
import gstyles from '../group/group.module.css';
import fstyles from './fanbases.module.css';
import { ClubCrest } from '../../art/ClubCrest';

export const rowFocusKey = (key: string) => `fanbase-${key}`;

export const pairName = (pair: { a: FanbaseSideView; b: FanbaseSideView }) =>
  `${pair.a.club.name} – ${pair.b.club.name}`;

type SortKey = 'name' | 'type' | 'value' | 'members' | 'last';
const COLUMNS: SortColumns<FanbasePairView, SortKey> = {
  name: { value: pairName, dir: 'asc' },
  type: { value: (p) => RIVALRY_TYPES.indexOf(p.type), dir: 'asc' },
  value: { value: (p) => p.value, dir: 'desc' },
  members: { value: (p) => p.b.numbers, dir: 'desc' },
  last: { value: (p) => lastEpisode(p)?.date ?? null, dir: 'desc' },
};
const OWN_COLUMNS = { ...COLUMNS, name: { ...COLUMNS.name, value: (p: FanbasePairView) => p.b.club.name } };

/** Dense table of the pairs; ours name the other fanbase only and say more about it. */
export function PairTable({
  rows,
  scope,
  selectedKey,
  onSelect,
}: {
  rows: FanbasePairView[];
  scope: FanbasesScope;
  selectedKey: string;
  onSelect: (key: string) => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const own = scope === 'own';
  const { sorted, head } = useSort(rows, own ? OWN_COLUMNS : COLUMNS);
  return (
    <TableBox className={fstyles.table}>
      <table className={gstyles.dense} aria-label={t('fanbasesUi.tableLabel')} data-testid="fanbases-table">
        <thead>
          <tr>
            <SortHeader label={t(own ? 'fanbasesUi.column.fanbase' : 'fanbasesUi.column.pair')} {...head('name')} className={gstyles.left} />
            <SortHeader label={t('fanbasesUi.column.type')} {...head('type')} topic="word.fanbases.type" className={gstyles.left} />
            <SortHeader label={t('fanbasesUi.column.value')} {...head('value')} topic="word.fanbases.value" />
            {own && (
              <>
                <SortHeader label={t('fanbasesUi.column.members')} {...head('members')} topic="word.fanbases.members" />
                <th scope="col" className={`${gstyles.left} ${fstyles.wrap}`}>
                  <FactWord topic="word.fanbases.orientation" label={t('fanbasesUi.column.ideology')} />
                </th>
              </>
            )}
            <SortHeader label={t('fanbasesUi.column.last')} {...head('last')} className={gstyles.left} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => {
            const on = p.key === selectedKey;
            const name = own ? p.b.club.name : pairName(p);
            const last = lastEpisode(p);
            const { ideology } = p.b;
            return (
              <tr key={p.key} aria-selected={on}>
                <td className={gstyles.left}>
                  <FocusButton
                    focusKey={rowFocusKey(p.key)}
                    variant="nav"
                    selected={on}
                    className={`${gstyles.nameButton} ${fstyles.name}`}
                    aria-current={on ? 'true' : undefined}
                    aria-label={t('fanbasesUi.open', { name })}
                    onPress={() => onSelect(p.key)}
                  >
                    {!own && <ClubCrest id={p.a.club.id} />}
                    <ClubCrest id={p.b.club.id} />
                    <NameText>{name}</NameText>
                  </FocusButton>
                </td>
                <td className={gstyles.left}>{t(`rivalry.type.${p.type}`)}</td>
                <td>
                  <CellChange id={`pair:${p.key}`} value={p.value} better="neither">
                    <Tone value={p.value} scale="relation" />
                  </CellChange>
                </td>
                {own && (
                  <>
                    <td>{p.b.numbers}</td>
                    <td className={`${gstyles.left} ${fstyles.wrap}`}>
                      {ideology
                        ? t('groupUi.ideology', {
                            axis: t(`ideology.axis.${ideology.axis}`),
                            intensity: ideology.intensity,
                          })
                        : '—'}
                    </td>
                  </>
                )}
                <td className={gstyles.left}>
                  {last ? (
                    <>
                      {t(`rivalry.event.${last.kind}`)}
                      <span className={fstyles.sub}>{formatDate(last.date, language, false)}</span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableBox>
  );
}
