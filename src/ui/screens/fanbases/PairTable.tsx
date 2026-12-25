import { useTranslation } from 'react-i18next';
import type { FanbasePairView, FanbaseSideView } from '@/sim/rivals/views';
import { FocusButton } from '../../components/FocusButton';
import { NameText } from '../../components/NameLink';
import { formatDate } from '../../format';
import { useLanguage } from '../shared';
import { lastEpisode, type FanbasesScope } from './logic';
import gstyles from '../group/group.module.css';
import fstyles from './fanbases.module.css';

export const rowFocusKey = (key: string) => `fanbase-${key}`;

export const pairName = (pair: { a: FanbaseSideView; b: FanbaseSideView }) =>
  `${pair.a.club.name} – ${pair.b.club.name}`;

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
  return (
    <div className={`${gstyles.tableWrap} ${fstyles.table}`}>
      <table className={gstyles.dense} aria-label={t('fanbasesUi.tableLabel')} data-testid="fanbases-table">
        <thead>
          <tr>
            <th scope="col" className={gstyles.left}>
              {t(own ? 'fanbasesUi.column.fanbase' : 'fanbasesUi.column.pair')}
            </th>
            <th scope="col" className={gstyles.left}>
              {t('fanbasesUi.column.type')}
            </th>
            <th scope="col">{t('fanbasesUi.column.value')}</th>
            {own && (
              <>
                <th scope="col">{t('fanbasesUi.column.members')}</th>
                <th scope="col" className={`${gstyles.left} ${fstyles.wrap}`}>
                  {t('fanbasesUi.column.ideology')}
                </th>
              </>
            )}
            <th scope="col" className={gstyles.left}>
              {t('fanbasesUi.column.last')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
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
                    <NameText>{name}</NameText>
                  </FocusButton>
                </td>
                <td className={gstyles.left}>{t(`rivalry.type.${p.type}`)}</td>
                <td>{p.value}</td>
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
    </div>
  );
}
