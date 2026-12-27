import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { HIDDEN_KEYS } from '@/data/schemas/people';
import type { ProtagonistView } from '@/sim/career/views';
import { OptionGroup } from '../components/OptionGroup';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { formatCurrency, formatDate } from '../format';
import { QueryView } from './football/common';
import { ATTRIBUTE_GROUPS, attrTone, neighbourhoodZoneKey } from './career/logic';
import { MoneyTab } from './profile/MoneyTab';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';
import mstyles from './media/media.module.css';

const TABS = ['card', 'money'] as const;
type Tab = (typeof TABS)[number];

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

/** One attribute cell: the number is always shown, the colour is a second cue. */
export function AttributeCell({ t, name, value }: { t: TFunction; name: string; value: number | null }) {
  return (
    <li className={cstyles.attr}>
      <span>{name}</span>
      {value === null ? (
        <span className={`${cstyles.attrValue} ${cstyles.unknown}`} aria-label={t('profile.hiddenValue')}>
          ?
        </span>
      ) : (
        <span className={`${cstyles.attrValue} ${cstyles[attrTone(value)]}`}>{value}</span>
      )}
    </li>
  );
}

function ProfileBody({ p }: { p: ProtagonistView }) {
  const { t } = useTranslation();
  const hood = p.residence.neighbourhood;
  const zoneKey = hood ? neighbourhoodZoneKey(hood) : null;
  const hoodLabel = zoneKey ? t(zoneKey) : hood;
  const language = useLanguage();
  const status = p.status;
  const money = (n: number) => formatCurrency(n, language);
  const { partner, person, since } = p.personalLife;
  const loved = person && { name: `${person.firstName} ${person.lastName}`, context: p.gender };
  return (
    <>
      <div className={styles.grid}>
        <div className={styles.panel}>
          <h2>{t('profile.career')}</h2>
          <dl className={cstyles.stats}>
            <Stat label={t('profile.mainRole')} value={t(`role.${p.roles[0] ?? 'occasional-fan'}.name`)} />
            {p.roles[1] && <Stat label={t('profile.secondRole')} value={t(`role.${p.roles[1]}.name`)} />}
            <Stat label={t('profile.level')} value={p.level} />
            <Stat label={t('profile.respect')} value={Math.round(status.respect)} />
            <Stat label={t('profile.joinedOn')} value={p.joinedOn ? formatDate(p.joinedOn, language, false) : '—'} />
            <Stat label={t('profile.attendance')} value={t('profile.attendanceValue', { home: p.attendance.home, away: p.attendance.away })} />
            <Stat
              label={t('profile.tasks')}
              value={t('profile.tasksValue', { done: p.career.taskStats.completed, failed: p.career.taskStats.failed })}
            />
            <Stat label={t('profile.orientation')} value={`${t(`ideology.axis.${p.ideology.axis}`)} (${p.ideology.intensity})`} />
          </dl>
        </div>
        <div className={styles.panel}>
          <h2>{t('profile.condition')}</h2>
          <dl className={cstyles.stats}>
            <Stat label={t('profile.morale')} value={Math.round(status.morale)} />
            <Stat label={t('profile.fitness')} value={Math.round(status.condition)} />
            <Stat label={t('profile.availability')} value={`${Math.round(status.availability)}%`} />
            <Stat
              label={t('profile.injury')}
              value={status.injuryUntil ? t('profile.injuredUntil', { date: formatDate(status.injuryUntil, language, false) }) : t('profile.fit')}
            />
          </dl>
        </div>
        <div className={styles.panel}>
          <h2>{t('profile.job')}</h2>
          <dl className={cstyles.stats}>
            <Stat label={t('profile.occupation')} value={t(`career.occupation.${p.job.kind}`)} />
            <Stat label={t('profile.salary')} value={money(p.job.monthlySalary)} />
            <Stat label={t('profile.standing')} value={Math.round(p.job.standing)} />
            <Stat
              label={t('profile.absences')}
              value={
                p.job.absences > 0 && p.job.lastAbsenceOn
                  ? t('profile.absencesLast', { count: p.job.absences, date: formatDate(p.job.lastAbsenceOn, language, false) })
                  : p.job.absences
              }
            />
            <Stat label={t('profile.money')} value={money(p.personalMoney)} />
            <Stat label={t('profile.residence')} value={[hoodLabel, p.residence.city].filter(Boolean).join(', ')} />
          </dl>
        </div>
        <div className={styles.panel}>
          <h2>{t('profile.privateLife')}</h2>
          <dl className={cstyles.stats}>
            <Stat label={t('profile.partner')} value={t(`profile.partnerState.${partner}`, loved ?? {})} />
            {person && since && <Stat label={t(`profile.partnerSince.${partner}`)} value={formatDate(since, language, false)} />}
            {person && (
              <Stat label={t('profile.partnerSatisfaction', { name: person.firstName })} value={Math.round(p.personalLife.partnerSatisfaction)} />
            )}
            <Stat label={t('profile.familyPressure')} value={Math.round(p.personalLife.familyPressure)} />
            <Stat label={t('profile.children')} value={p.personalLife.children} />
          </dl>
        </div>
        <div className={styles.panel}>
          <h2>{t('profile.legal')}</h2>
          <dl className={cstyles.stats}>
            <Stat
              label={t('profile.daspo')}
              value={
                status.daspo
                  ? t('profile.daspoUntil', { date: formatDate(status.daspo.until, language, false) })
                  : t('profile.none')
              }
            />
            <Stat label={t('profile.heat')} value={Math.round(status.heat)} />
            <Stat
              label={t('profile.cases')}
              value={p.legalRecord.length === 0 ? t('profile.none') : p.legalRecord.length}
            />
          </dl>
        </div>
      </div>
      {(Object.keys(ATTRIBUTE_GROUPS) as Array<keyof typeof ATTRIBUTE_GROUPS>).map((g) => (
        <div key={g} className={styles.panel}>
          <h2>{t(`profile.group.${g}`)}</h2>
          <ul className={cstyles.attrGrid}>
            {ATTRIBUTE_GROUPS[g].map((k) => (
              <AttributeCell key={k} t={t} name={t(`attribute.${k}`)} value={p.attributes[k]} />
            ))}
          </ul>
        </div>
      ))}
      <div className={styles.panel}>
        <h2>{t('profile.group.hidden')}</h2>
        <p className={styles.dim}>{t('profile.hiddenHint')}</p>
        <ul className={cstyles.attrGrid}>
          {HIDDEN_KEYS.map((k) => (
            <AttributeCell key={k} t={t} name={t(`attribute.${k}`)} value={null} />
          ))}
        </ul>
      </div>
    </>
  );
}

/** Profile of the protagonist: his card and his own money (sez. 9.3, 26). */
export function ProfileScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('card');
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getProtagonist(), [snapshot]);
  return (
    <section className={styles.screen} aria-labelledby="profile-title">
      {!q.data && <h1 id="profile-title">{t('profile.title')}</h1>}
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={q.data !== null}>
        {q.data && (
          <>
            <div className={mstyles.header}>
              <div className={styles.header}>
                <h1 id="profile-title">{`${q.data.firstName} ${q.data.lastName}`}</h1>
                <span className={styles.dim}>
                  {t('profile.ageLine', { age: q.data.age })} · {q.data.group ? q.data.group.name : t('profile.noGroup')}
                </span>
              </div>
              <OptionGroup<Tab>
                label={t('profile.tabs')}
                value={tab}
                onChange={setTab}
                options={TABS.map((value) => ({ value, label: t(`profile.tab.${value}`) }))}
              />
            </div>
            {tab === 'card' ? <ProfileBody p={q.data} /> : <MoneyTab />}
          </>
        )}
      </QueryView>
    </section>
  );
}
