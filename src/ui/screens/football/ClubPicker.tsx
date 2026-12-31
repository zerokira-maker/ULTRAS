import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { ClubListItem } from '@/sim/football/views';
import { getSimClient } from '../../sim/simClient';
import { FocusButton } from '../../components/FocusButton';
import { Loading } from '../../components/States';
import { FocusInput } from '../../components/FocusInput';
import { OptionGroup } from '../../components/OptionGroup';
import { ClubCrest } from '../../art/ClubCrest';
import { Icon } from '../../art/icons';
import { clubColorVars } from '../../accent';
import { filterClubs, groupByLeague, tiersOf } from './logic';
import styles from './football.module.css';
import screenStyles from '../screens.module.css';

/** Club choice of the new game: search, league filter, grouped list. The club is mandatory. */
export function ClubPicker({
  selectedId,
  onSelect,
  aside,
  children,
}: {
  selectedId: string | null;
  onSelect: (club: ClubListItem) => void;
  /** Under the big crest. */
  aside?: React.ReactNode;
  /** Rendered between the selection status and the list (action buttons). */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [clubs, setClubs] = useState<ClubListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [tier, setTier] = useState<string>('all');

  useEffect(() => {
    let active = true;
    getSimClient()
      .listClubs()
      .then((list) => active && setClubs(list))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, []);

  const tiers = useMemo(() => tiersOf(clubs ?? []), [clubs]);
  const groups = useMemo(
    () => groupByLeague(filterClubs(clubs ?? [], { query, tier: tier === 'all' ? null : Number(tier) })),
    [clubs, query, tier],
  );
  const selected = clubs?.find((c) => c.id === selectedId) ?? null;
  /** The one the focus or the pointer is on: its crest and colours are shown while the list goes by. */
  const [seenId, setSeenId] = useState<string | null>(null);
  const shown = clubs?.find((c) => c.id === seenId) ?? selected;

  if (failed || !clubs) {
    return (
      <div className={styles.picker}>
        {failed ? (
          <p role="alert">{t('error.generic')}</p>
        ) : (
          <Loading />
        )}
        {children}
      </div>
    );
  }

  return (
    <div className={styles.pickerLayout}>
    <div className={styles.picker}>
      <h2>{t('start.chooseClub')}</h2>
      <label htmlFor="club-search">{t('start.searchClub')}</label>
      <FocusInput
        id="club-search"
        focusKey="club-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <OptionGroup
        label={t('start.leagueFilter')}
        value={tier}
        onChange={setTier}
        options={[
          { value: 'all', label: t('start.allLeagues') },
          ...tiers.map((x) => ({ value: String(x.tier), label: x.shortName })),
        ]}
      />
      <p className={screenStyles.dim} aria-live="polite" data-testid="club-selection">
        {selected
          ? t('start.selectedClub', { club: selected.name, league: selected.leagueName })
          : t('start.noClubSelected')}
      </p>
      {children}
      <div className={styles.pickList} data-testid="club-list">
        {groups.length === 0 && <p className={screenStyles.dim}>{t('start.noResults')}</p>}
        {groups.map((g) => (
          <section key={g.leagueId} aria-label={g.leagueName}>
            <h3>{g.leagueName}</h3>
            {g.clubs.map((c) => (
              <FocusButton
                key={c.id}
                className={styles.pickItem}
                role="radio"
                aria-checked={c.id === selectedId}
                selected={c.id === selectedId}
                onFocus={() => setSeenId(c.id)}
                onMouseEnter={() => setSeenId(c.id)}
                onPress={() => onSelect(c)}
              >
                <ClubCrest id={c.id} size={32} />
                {c.name}
                <span className={styles.pickMeta}>
                  {c.city}
                  {c.poolLabel ? ` · ${t('league.pool', { label: c.poolLabel })}` : ''} ·{' '}
                  {t('start.strength', { value: c.strength })}
                </span>
              </FocusButton>
            ))}
          </section>
        ))}
      </div>
    </div>
    <aside className={styles.pickerSide}>
      <div className={styles.showcase} style={shown ? (clubColorVars(shown.colors) as CSSProperties) : undefined} aria-hidden="true">
        {shown ? (
          <>
            <ClubCrest id={shown.id} size={168} />
            <strong>{shown.name}</strong>
            <span className={screenStyles.dim}>
              {shown.city} · {shown.leagueName}
            </span>
          </>
        ) : (
          <Icon name="badge" size={120} />
        )}
      </div>
      {aside}
    </aside>
    </div>
  );
}
