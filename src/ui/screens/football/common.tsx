/** Small building blocks shared by the football screens. */
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { ClubRef, CompetitionIndexView, MatchView, RoundLabel } from '@/sim/football/views';
import type { FormLetter } from '@/sim/football/standings';
import { FocusButton } from '../../components/FocusButton';
import { NameText } from '../../components/NameLink';
import { OptionGroup, type Option } from '../../components/OptionGroup';
import { Failure, Loading } from '../../components/States';
import { uiStore } from '../../uiStore';
import styles from './football.module.css';

export function roundText(t: TFunction, label: RoundLabel): string {
  return t(label.key, label.params);
}

export function Swatch({ club }: { club: ClubRef }) {
  return (
    <span
      className={styles.swatch}
      style={{ background: club.colors[0], borderColor: club.colors[1] }}
      aria-hidden="true"
    />
  );
}

/** Club name as a button that opens the club screen. */
export function ClubLink({ club, className }: { club: ClubRef; className?: string }) {
  const { t } = useTranslation();
  return (
    <FocusButton
      variant="nav"
      className={`${styles.clubButton} ${className ?? ''}`}
      aria-label={t('club.open', { club: club.name })}
      onPress={() => uiStore.getState().openClub(club.id)}
    >
      <Swatch club={club} />
      <NameText>{club.name}</NameText>
    </FocusButton>
  );
}

/** Names side by side, each with its colours; ours stands out. */
export function ClubNames({ clubs, ownId }: { clubs: readonly ClubRef[]; ownId: string }) {
  return (
    <ul className={styles.clubs}>
      {clubs.map((c) => (
        <li key={c.id} className={c.id === ownId ? styles.ours : undefined}>
          <Swatch club={c} />
          {c.name}
        </li>
      ))}
    </ul>
  );
}

export function OutcomeChip({ outcome }: { outcome: FormLetter }) {
  const { t } = useTranslation();
  return <span className={`${styles.chip} ${styles[`chip${outcome}`]}`}>{t(`football.form.${outcome}`)}</span>;
}

export function FormChips({ form }: { form: readonly FormLetter[] }) {
  return (
    <span className={styles.form}>
      {form.map((f, i) => (
        <OutcomeChip key={i} outcome={f} />
      ))}
    </span>
  );
}

/** "2 – 1", with extra time / penalties for knockouts; null result = kickoff time. */
export function scoreText(t: TFunction, m: MatchView): string {
  const r = m.result;
  if (!r) return m.kickoff;
  const base = `${r.home} – ${r.away}`;
  if (r.pens) return `${base} (${t('football.pens', { home: r.pens[0], away: r.pens[1] })})`;
  if (r.aet) return `${base} ${t('football.aet')}`;
  return base;
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: ReadonlyArray<Option<T>>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return options.length > 1 ? (
    <OptionGroup options={options} value={value} onChange={onChange} label={label} />
  ) : null;
}

/** Loading / error placeholder; renders children when data is ready. */
export function QueryView({
  loading,
  errorKey,
  hasData,
  retry,
  children,
}: {
  loading: boolean;
  errorKey: string | null;
  hasData: boolean;
  /** Asks again after an error. */
  retry?: () => void;
  children: React.ReactNode;
}) {
  if (errorKey || (!hasData && !loading)) return <Failure errorKey={errorKey ?? 'error.generic'} onRetry={retry} />;
  if (!hasData) return <Loading />;
  return <>{children}</>;
}

/** League tabs + pool tabs; `tableId` is the selected table (league id or pool id). */
export function TableSelector({
  index,
  tableId,
  onChange,
}: {
  index: CompetitionIndexView;
  tableId: string;
  onChange: (tableId: string) => void;
}) {
  const { t } = useTranslation();
  const league = index.leagues.find((l) => l.tables.some((x) => x.id === tableId)) ?? index.leagues[0];
  if (!league) return null;
  const pick = (leagueId: string) => {
    const l = index.leagues.find((x) => x.id === leagueId);
    if (!l) return;
    onChange(l.tables.find((x) => x.id === index.followedTableId)?.id ?? l.tables[0]?.id ?? tableId);
  };
  return (
    <div className={styles.selector}>
      <Tabs
        label={t('football.league')}
        options={index.leagues.map((l) => ({ value: l.id, label: l.name }))}
        value={league.id}
        onChange={pick}
      />
      <Tabs
        label={t('football.pool')}
        options={league.tables.map((x) => ({
          value: x.id,
          label: t('league.pool', { label: x.poolLabel ?? '' }),
        }))}
        value={tableId}
        onChange={onChange}
      />
    </div>
  );
}
