import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BannersView, BannerTheftView } from '@/sim/banners/views';
import { BannerCloth } from '../art/BannerCloth';
import { clubColors } from '../art/ClubCrest';
import { ConfirmDialog } from '../components/Dialog';
import { Dropdown } from '../components/Dropdown';
import { Enter } from '../components/Enter';
import { FocusButton } from '../components/FocusButton';
import { NameLink } from '../components/NameLink';
import { OptionGroup } from '../components/OptionGroup';
import { TableBox } from '../components/Table';
import { formatDate } from '../format';
import { FactWord, ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { BANNERS_TABS, filterThefts, HISTORY_STEP, type BannersTab, type BannersUiState } from './banners/logic';
import { QueryView } from './football/common';
import { FocusRow } from './justice/Parts';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';
import bstyles from './banners/banners.module.css';

const update = (patch: Partial<BannersUiState>): void => uiStore.setState((s) => ({ banners: { ...s.banners, ...patch } }));

/** One pezza taken by the group: whole, or what is left of it. */
function Trophy({ theft: b, canBurn, onBurn }: { theft: BannerTheftView; canBurn: boolean; onBurn: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const busy = useGameStore((s) => s.busy);
  return (
    <li className={bstyles.card} data-testid="trophy" data-burned={b.burnedOn !== null}>
      <BannerCloth id={b.id} name={b.from.group} colors={clubColors(b.from.clubId)} burned={b.burnedOn !== null} />
      <h2>{b.burnedOn ? t('bannersUi.remains', { club: b.from.club }) : b.from.group}</h2>
      <div className={bstyles.facts}>
        {b.burnedOn ? <span>{t('bannersUi.of', { group: b.from.group })}</span> : <span>{t('bannersUi.fans', { club: b.from.club })}</span>}
        <span>{t('bannersUi.takenOn', { date: formatDate(b.on, language, false) })}</span>
        {b.burnedOn && <span>{t('bannersUi.burnedOn', { date: formatDate(b.burnedOn, language, false) })}</span>}
      </div>
      {canBurn && !b.burnedOn && (
        <div className={bstyles.action}>
          <FocusButton variant="danger" focusKey={`burn-${b.id}`} aria-label={`${t('bannersUi.burn')}: ${b.from.group}`} disabled={busy} onPress={onBurn}>
            {t('bannersUi.burn')}
          </FocusButton>
        </div>
      )}
    </li>
  );
}

/** Who can light the fire, when it is not him. */
function whoDecides(v: BannersView): { key: string; params: Record<string, string> } | null {
  if (v.group === null) return { key: 'bannersUi.who.noGroup', params: {} };
  if (v.canBurn) return { key: 'bannersUi.who.you', params: { group: v.group } };
  if (v.deciders.length === 0) return { key: 'bannersUi.who.nobody', params: { group: v.group } };
  return { key: 'bannersUi.who.others', params: { group: v.group, names: v.deciders.join(', ') } };
}

function Ours({ view: v }: { view: BannersView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const [asking, setAsking] = useState<BannerTheftView | null>(null);
  const who = whoDecides(v);
  return (
    <>
      {who && <p data-testid="banners-who">{t(who.key, who.params)}</p>}
      {v.trophies.length === 0 ? (
        v.group !== null && <p className={styles.dim}>{t('bannersUi.noneOurs', { group: v.group })}</p>
      ) : (
        <ul className={bstyles.grid}>
          {v.trophies.map((b) => (
            <Trophy key={b.id} theft={b} canBurn={v.canBurn} onBurn={() => setAsking(b)} />
          ))}
        </ul>
      )}
      {asking && (
        <ConfirmDialog
          danger
          title={t('bannersUi.confirmTitle', { group: asking.from.group })}
          body={t('bannersUi.confirmBody', { group: asking.from.group, club: asking.from.club })}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            const theftId = asking.id;
            setAsking(null);
            void actions.dispatch({ type: 'burnBanner', theftId });
          }}
        />
      )}
    </>
  );
}

function Fate({ theft: b }: { theft: BannerTheftView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return <>{b.burnedOn ? t('bannersUi.fate.burned', { date: formatDate(b.burnedOn, language, false) }) : t('bannersUi.fate.kept')}</>;
}

function History({ view: v, filter }: { view: BannersView; filter: BannersUiState }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [limit, setLimit] = useState(HISTORY_STEP);
  // A club that is no longer named anywhere does not hide the list.
  const club = v.clubs.some((c) => c.id === filter.club) ? filter.club : '';
  const rows = filterThefts(v.history, { club, twins: filter.twins });
  return (
    <>
      <div className={bstyles.filters}>
        <OptionGroup<'all' | 'twins'>
          label={t('bannersUi.filter')}
          value={filter.twins ? 'twins' : 'all'}
          onChange={(next) => update({ twins: next === 'twins' })}
          options={[
            { value: 'all', label: t('bannersUi.all') },
            { value: 'twins', label: t('mediaUi.news.twins') },
          ]}
        />
        {v.clubs.length > 0 && (
          <Dropdown
            label={t('bannersUi.team')}
            focusKey="banners-club"
            value={club}
            onChange={(next) => update({ club: next })}
            options={[{ value: '', label: t('bannersUi.everyTeam') }, ...v.clubs.map((c) => ({ value: c.id, label: c.name }))]}
          />
        )}
      </div>
      {rows.length === 0 ? (
        <p className={styles.dim}>{t(v.history.length === 0 ? 'bannersUi.noHistory' : 'bannersUi.noMatch')}</p>
      ) : (
        <TableBox>
          <table className={gstyles.dense} data-testid="banners-history">
            <thead>
              <tr>
                {(['date', 'by', 'from', 'fate'] as const).map((c) => (
                  <th key={c} scope="col" className={gstyles.left}>
                    {t(`bannersUi.column.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((b) => (
                <FocusRow key={b.id} focusKey={`theft-${b.id}`} marked={b.ours}>
                  <td className={gstyles.left}>{formatDate(b.on, language, false)}</td>
                  {[b.by, b.from].map((side, i) => (
                    <td key={i} className={gstyles.left}>
                      <div>{side.group}</div>
                      <NameLink onPress={() => uiStore.getState().openClub(side.clubId)}>{side.club}</NameLink>
                    </td>
                  ))}
                  <td className={gstyles.left}>
                    <Fate theft={b} />
                  </td>
                </FocusRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      )}
      {rows.length > limit && (
        <div className={styles.actions}>
          <FocusButton focusKey="banners-more" onPress={() => setLimit(limit + HISTORY_STEP)}>
            {t('bannersUi.more')}
          </FocusButton>
        </div>
      )}
    </>
  );
}

/** The stolen pezze: the ones his group has taken, and every theft there has been. */
export function BannersScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const filter = useUiStore((s) => s.banners);
  const q = useSimQuery((c) => c.getBanners(), [snapshot]);
  const v = q.data;
  return (
    <section className={styles.screen} aria-labelledby="banners-title">
      <div className={styles.header}>
        <h1 id="banners-title"><ScreenWord screen="banners" label={t('nav.banners')} /></h1>
        {v?.group && <span className={styles.dim}>{v.group}</span>}
      </div>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={v !== null} retry={q.retry}>
        {v && (
          <>
            <OptionGroup<BannersTab>
              label={t('bannersUi.tabs')}
              value={filter.tab}
              onChange={(tab) => update({ tab })}
              options={BANNERS_TABS.map((value) => ({ value, label: t(`bannersUi.tab.${value}`) }))}
            />
            <Enter key={filter.tab}>{filter.tab === 'ours' ? <Ours view={v} /> : <History view={v} filter={filter} />}</Enter>
            <p className={styles.dim}>
              <FactWord topic="word.club.banner" label={t('bannersUi.rule')} />
            </p>
          </>
        )}
      </QueryView>
    </section>
  );
}
