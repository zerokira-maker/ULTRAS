import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { doesFocusableExist, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { NpcView } from '@/sim/football/views';
import { RIVALRY_TYPES } from '@/sim/rivals/types';
import { useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { SortHeader, TableBox } from '../components/Table';
import { Tone } from '../components/Tone';
import { formatSeason, formatShortDate } from '../format';
import { clubColorVars } from '../accent';
import type { Topic } from '../guide/rules';
import { FactWord, ScreenWord } from '../guide/Words';
import { useLanguage } from './shared';
import { FocusRow } from './justice/Parts';
import { ClubLink, FormChips, OutcomeChip, QueryView, roundText, scoreText } from './football/common';
import { nextSort, outcomeFor, sortFootballers, type FootballerSortKey, type SortState } from './football/logic';
import styles from './screens.module.css';
import fstyles from './football/football.module.css';
import { ClubGroups, groupRowKey } from './football/ClubGroups';
import { ClubCrest } from '../art/ClubCrest';
import { PersonFace } from '../art/PersonFace';

/** Only some sides of a character change how things go: the box of the others says so. */
function Person({ role, npc, wear, clubId, extra, telling = {} }: { role: string; npc: NpcView; wear: 'suit' | 'track'; clubId: string; extra: [string, number][]; telling?: Partial<Record<string, Topic>> }) {
  const { t } = useTranslation();
  return (
    <div className={styles.panel}>
      <h2>{role}</h2>
      <p className={fstyles.npc}>
        <PersonFace person={{ id: null, name: `${npc.firstName} ${npc.lastName}`, age: npc.age, nationality: npc.nationality }} size={64} wear={wear} clubId={clubId} />
        <strong>
          {npc.firstName} {npc.lastName}
        </strong>{' '}
        <span className={styles.dim}>
          {npc.nationality} · {t('club.age', { age: npc.age })}
        </span>
      </p>
      <dl className={fstyles.kv}>
        {extra.map(([label, value]) => (
          <div key={label} style={{ display: 'contents' }}>
            <dt>
              <FactWord topic={telling[label] ?? 'word.club.trait'} label={t(label)} />
            </dt>
            <dd>
              <Tone value={value} scale="attribute" />
            </dd>
          </div>
        ))}
        {(['ambition', 'patience', 'temper', 'integrity'] as const).map((k) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt>
              <FactWord topic={telling[k] ?? 'word.club.trait'} label={t(`club.character.${k}`)} />
            </dt>
            <dd>
              <Tone value={npc.character[k]} scale="attribute" />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const footballerRowKey = (id: string): string => `footballer-${id}`;

export function ClubScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const clubId = useUiStore((s) => s.clubId) ?? snapshot?.followedClub.id ?? '';
  const detail = useSimQuery((c) => c.getClub(clubId), [snapshot?.date, clubId]);
  const [sort, setSort] = useState<SortState<FootballerSortKey>>({ key: 'position', dir: 'asc' });
  const d = detail.data;
  const footballers = useMemo(() => (d ? sortFootballers(d.footballers, sort) : []), [d, sort]);
  // Opened from the search: the row that was looked for takes the focus once, and stays marked.
  const seek = useUiStore((s) => s.clubSeek);
  const ready = d?.club.id === clubId;
  useEffect(() => {
    if (!seek || !ready) return;
    const key = seek.kind === 'group' ? groupRowKey(seek.id) : footballerRowKey(seek.id);
    if (doesFocusableExist(key)) void setFocus(key).then(() => document.querySelector('[data-marked]')?.scrollIntoView({ block: 'center' }));
  }, [seek, ready]);
  const isOther = useUiStore((s) => s.clubId) !== null;

  const sortHeader = (key: FootballerSortKey, label: string, dir: 'asc' | 'desc' = 'desc', left = false, topic?: Topic) => (
    <SortHeader
      label={label}
      topic={topic}
      dir={sort.key === key ? sort.dir : null}
      onSort={() => setSort((s) => nextSort(s, key, dir))}
      className={left ? fstyles.left : undefined}
    />
  );

  return (
    <section className={styles.screen} aria-labelledby="club-title">
      <QueryView loading={detail.loading} errorKey={detail.errorKey} hasData={d !== null} retry={detail.retry}>
        {d && (
          <>
            <div className={fstyles.band} style={clubColorVars(d.club.colors) as CSSProperties}>
              <div className={styles.header}>
                <ClubCrest id={d.club.id} size={64} />
                <h1 id="club-title"><ScreenWord screen="club" label={d.club.name} /></h1>
                <span className={styles.dim}>
                  {d.club.city} ({d.club.region}) · {d.club.leagueName}
                  {d.club.poolLabel ? ` ${t('league.pool', { label: d.club.poolLabel })}` : ''}
                </span>
                {d.followed && <span className={fstyles.nextMark}>{t('club.followed')}</span>}
                {d.followed && (
                  <FocusButton onPress={() => uiStore.getState().setScreen('society')}>
                    {t('clubUi.title')}
                  </FocusButton>
                )}
                {isOther && (
                  <>
                    <FocusButton onPress={() => uiStore.getState().setScreen(uiStore.getState().returnScreen)}>
                      {t('common.back')}
                    </FocusButton>
                    <FocusButton onPress={() => uiStore.getState().setScreen('club')}>
                      {t('club.showFollowed')}
                    </FocusButton>
                  </>
                )}
              </div>
              <dl className={styles.figures}>
                {d.standing && (
                  <>
                    <div>
                      <dt>{t('club.position')}</dt>
                      <dd>{t('club.positionValue', { pos: d.standing.pos, points: d.standing.points })}</dd>
                    </div>
                    {d.standing.form.length > 0 && (
                      <div>
                        <dt><FactWord topic="word.table.form" label={t('standings.column.form.long')} /></dt>
                        <dd><FormChips form={d.standing.form} /></dd>
                      </div>
                    )}
                  </>
                )}
                <div>
                  <dt><FactWord topic="word.club.strength" label={t('club.strength')} /></dt>
                  <dd>{d.club.strength}</dd>
                </div>
                <div>
                  <dt><FactWord topic="word.club.objective" label={t('club.objective')} /></dt>
                  <dd>{t(d.objectiveKey)}</dd>
                </div>
              </dl>
            </div>
            <div className={fstyles.statGrid}>
              <Person
                role={t('club.president')}
                npc={d.president}
                wear="suit"
                clubId={d.club.id}
                extra={[['club.wealth', d.president.wealth]]}
                telling={{ patience: 'word.club.patience', temper: 'word.club.temper' }}
              />
              <Person
                role={t('club.coach')}
                npc={d.coach}
                wear="track"
                clubId={d.club.id}
                extra={[['club.quality', d.coach.quality]]}
                telling={{ 'club.quality': 'word.club.quality' }}
              />
            </div>

            <div className={styles.panel} data-testid="club-relations">
              <h2><FactWord topic="word.club.relations" label={t('club.relations')} /></h2>
              {d.relations.length === 0 ? (
                <p className={styles.dim}>{t('club.none')}</p>
              ) : (
                <dl className={`${fstyles.kv} ${fstyles.relations}`}>
                  {RIVALRY_TYPES.filter((type) => d.relations.some((r) => r.type === type)).map((type) => (
                    <div key={type} style={{ display: 'contents' }}>
                      <dt>
                        <FactWord topic={`word.fanbases.${type}`} label={t(`rivalry.type.${type}`)} />
                      </dt>
                      <dd>
                        {d.relations
                          .filter((r) => r.type === type)
                          .map((r) => (
                            <ClubLink key={r.club.id} club={r.club} />
                          ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <ClubGroups groups={d.groups} marked={seek?.kind === 'group' ? seek.id : null} />

            <div className={styles.panel}>
              <h2><FactWord topic="word.club.footballers" label={t('club.footballers')} /></h2>
              <TableBox>
                <table className={fstyles.dense} data-testid="footballers-table">
                  <thead>
                    <tr>
                      {sortHeader('position', t('club.column.position'), 'asc')}
                      {sortHeader('name', t('club.column.name'), 'asc', true)}
                      {sortHeader('age', t('club.column.age'), 'asc')}
                      {sortHeader('rating', t('club.column.rating'), 'desc', false, 'word.club.rating')}
                      {sortHeader('apps', t('club.column.apps'))}
                      {sortHeader('goals', t('club.column.goals'))}
                    </tr>
                  </thead>
                  <tbody>
                    {footballers.map((f) => (
                      <FocusRow key={f.id} focusKey={footballerRowKey(f.id)} marked={seek?.kind === 'footballer' && seek.id === f.id}>
                        <td>{t(`football.position.${f.position}`)}</td>
                        <td className={fstyles.left}>
                          <span className={fstyles.withFace}>
                            <PersonFace
                              person={{ id: f.id, name: `${f.firstName} ${f.lastName}`, age: f.age, nationality: f.nationality }}
                              size={32}
                              wear="kit"
                              clubId={d.club.id}
                            />
                            <span>
                              {f.firstName} {f.lastName} <span className={styles.dim}>({f.nationality})</span>
                            </span>
                          </span>
                        </td>
                        <td>{f.age}</td>
                        <td>
                          <Tone value={f.rating} />
                        </td>
                        <td>{f.apps}</td>
                        <td>{f.goals}</td>
                      </FocusRow>
                    ))}
                  </tbody>
                </table>
              </TableBox>
            </div>

            <div className={fstyles.statGrid}>
              <div className={styles.panel}>
                <h2>{t('club.lastMatches')}</h2>
                {d.lastMatches.length === 0 ? (
                  <p className={styles.dim}>{t('club.none')}</p>
                ) : (
                  <ul className={fstyles.lines}>
                    {d.lastMatches.map((m) => (
                      <li key={m.id}>
                        {m.result ? <OutcomeChip outcome={outcomeFor(d.club.id, m.home.id, m.result)} /> : <span />}
                        <span>
                          {m.home.name} – {m.away.name} <span className={styles.dim}>({roundText(t, m.round)})</span>
                        </span>
                        <strong>{scoreText(t, m)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className={styles.panel}>
                <h2>{t('club.nextMatches')}</h2>
                {d.nextMatches.length === 0 ? (
                  <p className={styles.dim}>{t('club.none')}</p>
                ) : (
                  <ul className={fstyles.lines}>
                    {d.nextMatches.map((m) => (
                      <li key={m.id}>
                        <span className={styles.dim}>{formatShortDate(m.date, language)}</span>
                        <span>
                          {m.home.name} – {m.away.name} <span className={styles.dim}>({roundText(t, m.round)})</span>
                        </span>
                        <strong className={styles.dim}>{m.kickoff}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className={styles.panel}>
                <h2>{t('club.honours')}</h2>
                {d.honours.leagueTitles.length === 0 && d.honours.cups.length === 0 ? (
                  <p className={styles.dim}>{t('club.none')}</p>
                ) : (
                  <ul className={styles.list}>
                    {d.honours.leagueTitles.map((h) => (
                      <li key={`${h.season}-${h.leagueId}`}>
                        {t('club.leagueTitle', { league: h.leagueName, season: formatSeason(h.season) })}
                      </li>
                    ))}
                    {d.honours.cups.map((s) => (
                      <li key={`cup-${s}`}>{t('club.cupTitle', { season: formatSeason(s) })}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className={styles.panel}>
              <h2>{t('club.history')}</h2>
              {d.history.length === 0 ? (
                <p className={styles.dim}>{t('club.none')}</p>
              ) : (
                <TableBox>
                  <table className={fstyles.dense}>
                    <thead>
                      <tr>
                        <th scope="col">{t('honours.season')}</th>
                        <th scope="col" className={fstyles.left}>
                          {t('football.league')}
                        </th>
                        <th scope="col">{t('standings.column.pos.short')}</th>
                        <th scope="col">{t('standings.column.points.short')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.history.map((h) => (
                        <tr key={`${h.season}-${h.leagueId}`}>
                          <td>{formatSeason(h.season)}</td>
                          <td className={fstyles.left}>
                            {h.leagueName}
                            {h.poolLabel ? ` · ${t('league.pool', { label: h.poolLabel })}` : ''}
                          </td>
                          <td>{h.pos}</td>
                          <td>{h.points}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableBox>
              )}
            </div>
          </>
        )}
      </QueryView>
    </section>
  );
}
