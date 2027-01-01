import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TRANSPORTS, type Transport, type TripBan } from '@/sim/trips/types';
import type { TripMatchView, TripsView } from '@/sim/trips/views';
import { useGameActions, useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import { SortHeader, TableBox, useSort } from '../components/Table';
import type { SortColumns } from '../components/sorting';
import { formatCurrency, formatShortDate } from '../format';
import { FactWord, ScreenWord } from '../guide/Words';
import { QueryView } from './football/common';
import { FocusRow } from './justice/Parts';
import { PartAccess } from './matchplan/PartAccess';
import { commitmentText, forecastText, useLanguage } from './shared';
import styles from './screens.module.css';
import gstyles from './group/group.module.css';
import { ClubCrest } from '../art/ClubCrest';
import { Icon } from '../art/icons';
import { TRANSPORT_ICON } from '../art/iconMap';
import { SkyIcon } from '../art/SkyIcon';

const STEPS = [-10, -1, 1, 10] as const;

/** A ban says who decided it. */
const tripKey = (group: 'status' | 'locked', value: string, by: TripBan | null): string =>
  `trips.${group}.${value === 'banned' && by && by !== 'questura' ? 'bannedMeasure' : value}`;

type TripOption = TripMatchView['options'][number];
type OptionKey = 'transport' | 'capacity' | 'max' | 'cost' | 'group' | 'perHead';
const OPTION_COLUMNS: SortColumns<TripOption, OptionKey> = {
  transport: { value: (o) => TRANSPORTS.indexOf(o.transport), dir: 'asc' },
  capacity: { value: (o) => o.capacity, dir: 'desc' },
  max: { value: (o) => o.max, dir: 'desc' },
  cost: { value: (o) => o.cost, dir: 'asc' },
  group: { value: (o) => o.groupPays, dir: 'asc' },
  perHead: { value: (o) => o.perHead, dir: 'asc' },
};

/** Ways to travel, one to choose. */
function OptionsTable({
  options,
  transport,
  editable,
  onPick,
}: {
  options: TripOption[];
  transport: Transport | null;
  editable: boolean;
  onPick: (option: TripOption) => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { sorted, head } = useSort(options, OPTION_COLUMNS, { key: 'transport', dir: 'asc' });
  return (
    <TableBox>
      <table className={gstyles.dense} data-testid="trip-options">
        <thead>
          <tr>
            <SortHeader label={t('trips.column.transport')} {...head('transport')} topic="word.trips.transport" className={gstyles.left} />
            <SortHeader label={t('trips.column.capacity')} {...head('capacity')} topic="word.trips.capacity" />
            <SortHeader label={t('trips.column.max')} {...head('max')} topic="word.trips.max" />
            <SortHeader label={t('trips.column.cost')} {...head('cost')} topic="word.trips.cost" />
            <SortHeader label={t('trips.column.group')} {...head('group')} topic="word.trips.group" />
            <SortHeader label={t('trips.column.perHead')} {...head('perHead')} topic="word.trips.perHead" />
            <th scope="col" className={gstyles.left}>
              <FactWord topic="word.trips.arrival" label={t('trips.column.arrival')} stop={false} />
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((o) => (
            <tr key={o.transport}>
              <td className={gstyles.left}>
                <FocusButton
                  role="radio"
                  aria-checked={transport === o.transport}
                  selected={transport === o.transport}
                  disabled={!editable || o.block !== null}
                  onPress={() => onPick(o)}
                >
                  <Icon name={TRANSPORT_ICON[o.transport]} />
                  {t(`trip.transport.${o.transport}`)}
                </FocusButton>
              </td>
              <td>{o.capacity}</td>
              <td>{o.max}</td>
              <td>{formatCurrency(o.cost, language)}</td>
              <td>{formatCurrency(o.groupPays, language)}</td>
              <td>{formatCurrency(o.perHead, language)}</td>
              <td className={gstyles.left}>{o.block ? t(`trips.block.${o.block}`) : `${t(`trips.trait.${o.transport}`)} ${t(`trips.tiredness.${o.tiredness}`)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableBox>
  );
}

type TripHistory = TripsView['history'][number];
type HistoryKey = 'date' | 'opponent' | 'transport' | 'participants' | 'paid' | 'reputation';
const HISTORY_COLUMNS: SortColumns<TripHistory, HistoryKey> = {
  date: { value: (h) => h.date, dir: 'desc' },
  opponent: { value: (h) => h.opponentName, dir: 'asc' },
  transport: { value: (h) => (h.transport ? TRANSPORTS.indexOf(h.transport) : null), dir: 'asc' },
  participants: { value: (h) => h.participants, dir: 'desc' },
  paid: { value: (h) => h.paidByGroup, dir: 'desc' },
  reputation: { value: (h) => h.reputation, dir: 'desc' },
};

function HistoryTable({ history }: { history: TripHistory[] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { sorted, head } = useSort(history, HISTORY_COLUMNS);
  return (
    <TableBox>
      <table className={gstyles.dense} data-testid="trip-history">
        <thead>
          <tr>
            <SortHeader label={t('trips.history.date')} {...head('date')} className={gstyles.left} />
            <SortHeader label={t('trips.history.opponent')} {...head('opponent')} className={gstyles.left} />
            <SortHeader label={t('trips.column.transport')} {...head('transport')} className={gstyles.left} />
            <SortHeader label={t('trips.history.participants')} {...head('participants')} />
            <SortHeader label={t('trips.history.paid')} {...head('paid')} />
            <SortHeader label={t('trips.history.reputation')} {...head('reputation')} topic="word.trips.reputation" />
            <th scope="col" className={gstyles.left}>
              {t('trips.history.events')}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((h) => (
            <FocusRow key={h.matchId}>
              <td className={gstyles.left}>{formatShortDate(h.date, language)}</td>
              <td className={gstyles.left}>
                <ClubCrest id={h.opponentId} /> {h.opponentName}
                {h.status !== 'done' && <span className={gstyles.badge}>{t(tripKey('status', h.status, h.bannedBy))}</span>}
              </td>
              <td className={gstyles.left}>{h.transport ? <><Icon name={TRANSPORT_ICON[h.transport]} inline />{t(`trip.transport.${h.transport}`)}</> : '—'}</td>
              <td>{h.participants}</td>
              <td>{formatCurrency(h.paidByGroup, language)}</td>
              <td>{h.reputation}</td>
              <td className={gstyles.left}>
                {[
                  ...h.clashes.map((c) => t(`clash.resolution.${c.resolution}`)),
                  ...h.hospitality.map((club) => t('trips.history.hosted', { club })),
                ].join(' · ') || '—'}
              </td>
            </FocusRow>
          ))}
        </tbody>
      </table>
    </TableBox>
  );
}

/** "Are you coming?": his own seat, whoever organizes the trip. */
function OwnTrip({ match, money, onAnswered }: { match: TripMatchView; money: number; onAnswered: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const gender = useGameStore((s) => s.snapshot?.protagonist.gender ?? 'm');
  const { attend, cost, commitment } = match.own;
  // Nobody travels, or the trip has left already.
  if (match.prescriptions.banned || ['departed', 'done', 'cancelled'].includes(match.status)) return null;
  const answer = (value: boolean) => {
    if (value !== attend) void actions.dispatch({ type: 'planMatch', matchId: match.matchId, attend: value }).then(onAnswered);
  };
  return (
    <section className={styles.ask} aria-labelledby="trip-own-title" data-testid="trip-own">
      <div>
        <h3 id="trip-own-title"><FactWord topic="word.trips.own" label={t('tripsOwn.title')} /></h3>
        <p>
          <strong className={styles.big}>{cost > 0 ? formatCurrency(cost, language) : t('homeExt.paid')}</strong>{' '}
          <span className={styles.dim}>
            {[
              commitmentText(t, commitment, gender, language),
              cost > money && !attend ? t('tripsOwn.short', { money: formatCurrency(money, language) }) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </p>
      </div>
      <div className={styles.actions} role="radiogroup" aria-label={t('tripsOwn.title')}>
        {[true, false].map((value) => (
          <FocusButton
            key={String(value)}
            role="radio"
            focusKey={`trip-own-${value ? 'yes' : 'no'}`}
            aria-checked={attend === value}
            selected={attend === value}
            disabled={busy}
            onPress={() => answer(value)}
          >
            {t(value ? 'homeExt.attending' : 'homeExt.skipping')}
          </FocusButton>
        ))}
      </div>
    </section>
  );
}

/** Away trips (sez. 17): plan of the next away matches, questura prescriptions, history. */
export function TripsScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [transport, setTransport] = useState<Transport | null>(null);
  const [people, setPeople] = useState(0);
  const q = useSimQuery((c) => c.getTrips(), [snapshot?.date, version]);
  const view = q.data;
  const match: TripMatchView | null = view?.matches.find((m) => m.matchId === selected) ?? view?.matches[0] ?? null;

  // Local draft follows the stored plan (or the suggestion) whenever it changes.
  const draftKey = match ? `${match.matchId}|${match.plan?.transport}|${match.plan?.participants}|${match.status}` : '';
  useEffect(() => {
    if (!match) return;
    setTransport(match.plan?.transport ?? null);
    setPeople(match.plan && match.plan.participants > 0 ? match.plan.participants : match.suggested);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  const save = async (next: Transport | null, count: number): Promise<void> => {
    if (!match) return;
    await actions.dispatch({ type: 'setTripPlan', matchId: match.matchId, transport: next, participants: count });
    setVersion((v) => v + 1);
  };

  const editable = match !== null && match.lockedReason === null && !busy;
  const chosen = match?.options.find((o) => o.transport === transport) ?? null;
  const maxPeople = chosen?.max ?? 0;
  const quoteCost = chosen ? chosen.perHead : 0;

  return (
    <section className={styles.screen} aria-labelledby="trips-title">
      <h1 id="trips-title"><ScreenWord screen="trips" label={t('trips.title')} /></h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={view !== null} retry={q.retry}>
        {view && (
          <>
            <p className={styles.dim}>
              {t('trips.funds', {
                treasury: formatCurrency(view.treasury, language),
                money: formatCurrency(view.personalMoney, language),
              })}
            </p>
            {!view.hasGroup && <p className={styles.notice}>{t('trips.noGroup')}</p>}
            {view.matches.length === 0 && <p className={styles.dim}>{t('trips.noMatch')}</p>}
            {view.matches.length > 1 && match && (
              <OptionGroup<string>
                label={t('trips.matchSelect')}
                options={view.matches.map((m) => ({
                  value: m.matchId,
                  label: `${formatShortDate(m.date, language)} · ${m.opponentName}`,
                }))}
                value={match.matchId}
                onChange={setSelected}
              />
            )}
            {match && (
              <div className={styles.panel} data-testid="trip-match">
                <h2 className={gstyles.withCrest}><ClubCrest id={match.opponentId} size={32} />{t('trips.matchTitle', { opponent: match.opponentName })}</h2>
                <p className={styles.dim}>
                  {t('trips.matchFacts', {
                    date: formatShortDate(match.date, language),
                    kickoff: match.kickoff,
                    km: match.km,
                    days: match.daysLeft,
                    rivalry: t(`rivalry.type.${match.rivalry}`),
                  })}
                </p>
                <p>
                  <strong data-testid="trip-status">{t(tripKey('status', match.status, match.prescriptions.bannedBy))}</strong> ·{' '}
                  <span data-testid="trip-weather"><SkyIcon weather={match.weather} />{forecastText(t, match.weather)}</span>
                </p>
                <OwnTrip match={match} money={view.personalMoney} onAnswered={() => setVersion((v) => v + 1)} />
                {match.lockedReason && match.lockedReason !== 'role' && (
                  <p className={styles.notice} role="status">
                    {t(tripKey('locked', match.lockedReason, match.prescriptions.bannedBy))}
                  </p>
                )}
                <div className={styles.halves}>
                  <div className={styles.stack}>
                    <h3><FactWord topic="word.trips.plan" label={t('trips.plan.title')} /></h3>
                    {match.plan ? (
                      <p data-testid="trip-plan">
                        {match.plan.transport
                          ? t('trips.plan.summary', {
                              transport: t(`trip.transport.${match.plan.transport}`),
                              participants: match.plan.participants,
                              vehicles: match.plan.vehicles,
                              cost: formatCurrency(match.plan.cost, language),
                              group: formatCurrency(match.plan.groupPays, language),
                              perHead: formatCurrency(match.plan.perHead, language),
                            })
                          : t('trips.plan.none')}
                        {match.plan.auto ? ` · ${t('trips.plan.auto')}` : ''}
                      </p>
                    ) : (
                      <p className={styles.dim}>{t('trips.plan.notYet')}</p>
                    )}
                    <p className={styles.dim}>
                      {t('trips.sector', {
                        seats: match.guestSeats,
                        price: formatCurrency(match.ticketPrice, language),
                        size: match.groupSize,
                      })}
                    </p>
                    {view.hasGroup && (match.lockedReason === null || match.lockedReason === 'role') && (
                      <PartAccess
                        key={match.matchId}
                        part="trip"
                        matchId={match.matchId}
                        access={match.access}
                        owner={match.owner}
                        open
                        onAsked={() => setVersion((v) => v + 1)}
                      />
                    )}
                  </div>
                  <div className={styles.stack}>
                    <h3><FactWord topic="word.trips.prescriptions" label={t('trips.prescriptions.title')} /></h3>
                    <p className={styles.dim}>
                      {match.prescriptions.decided ? t('trips.prescriptions.decided') : t('trips.prescriptions.provisional')}
                    </p>
                    <ul className={styles.list} data-testid="trip-prescriptions">
                      {match.prescriptions.measures.map((m) => (
                        <li key={m.kind}>
                          {t('politics.ui.onMatch', {
                            measure: t(`politics.kind.${m.kind}.name`),
                            what: t(`politics.kind.${m.kind}.what`),
                            until: m.until,
                          })}
                        </li>
                      ))}
                      {match.prescriptions.bannedBy === 'questura' && <li><FactWord topic="word.trips.banned" label={t('trips.prescriptions.banned')} /></li>}
                      {/* How to travel is of no use when nobody can. */}
                      {!match.prescriptions.banned && (
                        <>
                          {match.prescriptions.residentsBan && <li><FactWord topic="word.trips.residentsBan" label={t('trips.prescriptions.residentsBan')} /></li>}
                          {match.prescriptions.escort && <li><FactWord topic="word.trips.escort" label={t('trips.prescriptions.escort')} /></li>}
                          {match.prescriptions.mandatoryRoute && <li><FactWord topic="word.trips.mandatoryRoute" label={t('trips.prescriptions.mandatoryRoute')} /></li>}
                          {match.prescriptions.fixedSchedule && <li><FactWord topic="word.trips.fixedSchedule" label={t('trips.prescriptions.fixedSchedule')} /></li>}
                        </>
                      )}
                      {!match.prescriptions.banned &&
                        match.prescriptions.measures.length === 0 &&
                        !match.prescriptions.residentsBan &&
                        !match.prescriptions.escort &&
                        !match.prescriptions.mandatoryRoute &&
                        !match.prescriptions.fixedSchedule && <li className={styles.dim}>{t('trips.prescriptions.none')}</li>}
                    </ul>
                  </div>
                </div>
                {/* Who does not decide reads the plan: no table of ways to travel he cannot choose. */}
                {match.lockedReason === null && (
                  <>
                  <OptionsTable
                    options={match.options}
                    transport={transport}
                    editable={editable}
                    onPick={(o) => {
                      setTransport(o.transport);
                      setPeople((p) => Math.min(Math.max(1, p), Math.max(1, o.max)));
                    }}
                  />
                  <div className={styles.actions} role="group" aria-label={t('trips.participants', { count: people })}>
                    <span data-testid="trip-people">{t('trips.participants', { count: people })}</span>
                    {STEPS.map((step) => (
                      <FocusButton
                        key={step}
                        disabled={!editable || transport === null}
                        onPress={() => setPeople((p) => Math.min(Math.max(1, p + step), Math.max(1, maxPeople)))}
                      >
                        {step > 0 ? `+${step}` : `${step}`}
                      </FocusButton>
                    ))}
                    <span className={styles.dim}>{t('trips.yourCost', { cost: formatCurrency(quoteCost, language) })}</span>
                  </div>
                  <div className={styles.actions}>
                    <FocusButton
                      variant="primary"
                      disabled={!editable || transport === null || people < 1}
                      onPress={() => void save(transport, people)}
                    >
                      {t('trips.save')}
                    </FocusButton>
                    <FocusButton variant="danger" disabled={!editable} onPress={() => void save(null, 0)}>
                      {t('trips.cancel')}
                    </FocusButton>
                  </div>
                  </>
                )}
              </div>
            )}
            <h2><FactWord topic="word.trips.history" label={t('trips.history.title')} /></h2>
            {view.history.length === 0 ? (
              <p className={styles.dim}>{t('trips.history.empty')}</p>
            ) : (
              <HistoryTable history={view.history} />
            )}
          </>
        )}
      </QueryView>
    </section>
  );
}
