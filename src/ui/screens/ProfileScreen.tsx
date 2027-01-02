import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { HIDDEN_KEYS, type AnyAttributeKey } from '@/data/schemas/people';
import type { ProtagonistView } from '@/sim/career/views';
import { OptionGroup } from '../components/OptionGroup';
import { bandOf } from '../components/bands';
import { Explain } from '../components/Explain';
import { Enter } from '../components/Enter';
import { CellChange, Figure } from '../components/Figure';
import { OwnMoney } from '../components/Money';
import type { Topic } from '../guide/rules';
import { FactWord, RoleWord, ScreenWord } from '../guide/Words';
import { useGameStore } from '../store/gameStore';
import { useSimQuery } from '../sim/useSimQuery';
import { formatCurrency, formatDate } from '../format';
import { QueryView } from './football/common';
import { ATTRIBUTE_GROUPS, neighbourhoodZoneKey } from './career/logic';
import { MoneyTab } from './profile/MoneyTab';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';
import mstyles from './media/media.module.css';
import { PersonFace } from '../art/PersonFace';

const TABS = ['card', 'money'] as const;
type Tab = (typeof TABS)[number];

function Stat({ label, value, topic }: { label: string; value: ReactNode; topic?: Topic }) {
  return (
    <>
      <dt>{topic ? <FactWord topic={topic} label={label} /> : label}</dt>
      <dd>{value}</dd>
    </>
  );
}

const Attribute = ({ value }: { value: number }) => (
  <span className={`${cstyles.attrValue} ${cstyles[bandOf(value, 'attribute')]}`}>{value}</span>
);

/** One attribute cell: the number is always shown, the colour is a second cue. */
export function AttributeCell({
  t,
  attribute,
  value,
  changeId,
}: {
  t: TFunction;
  attribute: AnyAttributeKey;
  value: number | null;
  /** Says how it has grown: the protagonist's own. */
  changeId?: string;
}) {
  return (
    <li className={cstyles.attr}>
      <FactWord row topic={`attribute.${attribute}`} label={t(`attribute.${attribute}`)} />
      {value === null ? (
        <span className={`${cstyles.attrValue} ${cstyles.unknown}`} aria-label={t('profile.hiddenValue')}>
          ?
        </span>
      ) : changeId ? (
        <CellChange id={changeId} value={value} better="higher">
          <Attribute value={value} />
        </CellChange>
      ) : (
        <Attribute value={value} />
      )}
    </li>
  );
}

/** The day he is back: its box recalls how he got hurt. */
function InjuryWord({ injury }: { injury: NonNullable<ProtagonistView['injury']> }) {
  const { t } = useTranslation();
  const { on, until } = injury;
  return (
    <Explain
      box={() => (
        <>
          <strong>{t('profile.injuryHow')}</strong>
          <p>{t(`profile.injuryCause.${injury.key}`, injury.params)}</p>
          <p>{on ? t('profile.injurySpan', { on, until }) : t('profile.injuryEnd', { until })}</p>
        </>
      )}
    >
      {t('profile.injuredUntil', { date: until })}
    </Explain>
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
          <dl className={cstyles.facts}>
            <Stat topic="word.profile.mainRole" label={t('profile.mainRole')} value={<RoleWord roleId={p.roles[0] ?? 'occasional-fan'} />} />
            {p.roles[1] && <Stat topic="word.profile.secondRole" label={t('profile.secondRole')} value={<RoleWord roleId={p.roles[1]} />} />}
            <Stat topic={`level.${p.level}`} label={t('profile.level')} value={p.level} />
            <Stat topic="stat.respect" label={t('profile.respect')} value={<Figure id="me:respect" value={Math.round(status.respect)} better="higher" count />} />
            <Stat topic="word.profile.joinedOn" label={t('profile.joinedOn')} value={p.joinedOn ? formatDate(p.joinedOn, language, false) : '—'} />
            <Stat topic="word.profile.attendance" label={t('profile.attendance')} value={t('profile.attendanceValue', { home: p.attendance.home, away: p.attendance.away })} />
            <Stat
              topic="word.profile.tasks"
              label={t('profile.tasks')}
              value={t('profile.tasksValue', { done: p.career.taskStats.completed, failed: p.career.taskStats.failed })}
            />
            <Stat topic="stat.orientation" label={t('profile.orientation')} value={`${t(`ideology.axis.${p.ideology.axis}`)} (${p.ideology.intensity})`} />
          </dl>
        </div>
        <div className={styles.panel}>
          <h2>{t('profile.condition')}</h2>
          <dl className={cstyles.facts}>
            <Stat topic="stat.morale" label={t('profile.morale')} value={<Figure id="me:morale" value={Math.round(status.morale)} better="higher" />} />
            <Stat topic="stat.condition" label={t('profile.fitness')} value={<Figure id="me:condition" value={Math.round(status.condition)} better="higher" />} />
            <Stat topic="stat.availability" label={t('profile.availability')} value={<Figure id="me:availability" value={Math.round(status.availability)} better="higher" show={(n) => `${n}%`} />} />
            <Stat
              topic="word.profile.injury"
              label={t('profile.injury')}
              value={p.injury ? <InjuryWord injury={p.injury} /> : t('profile.fit')}
            />
          </dl>
        </div>
        <div className={styles.panel}>
          <h2><FactWord topic="word.profile.job" label={t('profile.job')} /></h2>
          <dl className={cstyles.facts}>
            <Stat topic="word.profile.occupation" label={t('profile.occupation')} value={t(`career.occupation.${p.job.kind}`)} />
            <Stat topic="word.profile.salary" label={t('profile.salary')} value={money(p.job.monthlySalary)} />
            <Stat topic="stat.standing" label={t('profile.standing')} value={<Figure id={`me:standing:${p.job.kind}`} value={Math.round(p.job.standing)} better="higher" />} />
            <Stat
              topic="word.profile.absences"
              label={t('profile.absences')}
              value={
                p.job.absences > 0 && p.job.lastAbsenceOn
                  ? t('profile.absencesLast', { count: p.job.absences, date: formatDate(p.job.lastAbsenceOn, language, false) })
                  : p.job.absences
              }
            />
            <Stat topic="word.top.money" label={t('profile.money')} value={<OwnMoney />} />
            <Stat topic="word.profile.residence" label={t('profile.residence')} value={[hoodLabel, p.residence.city].filter(Boolean).join(', ')} />
          </dl>
        </div>
        <div className={styles.panel}>
          <h2><FactWord topic="word.profile.privateLife" label={t('profile.privateLife')} /></h2>
          <dl className={cstyles.facts}>
            <Stat label={t('profile.partner')} value={t(`profile.partnerState.${partner}`, loved ?? {})} />
            {person && since && <Stat label={t(`profile.partnerSince.${partner}`)} value={formatDate(since, language, false)} />}
            {person && (
              <Stat topic="stat.partner" label={t('profile.partnerSatisfaction', { name: person.firstName })} value={<Figure id={`me:partner:${since ?? person.firstName}`} value={Math.round(p.personalLife.partnerSatisfaction)} better="higher" />} />
            )}
            <Stat topic="stat.familyPressure" label={t('profile.familyPressure')} value={<Figure id="me:family" value={Math.round(p.personalLife.familyPressure)} better="lower" />} />
            <Stat label={t('profile.children')} value={p.personalLife.children} />
          </dl>
        </div>
        <div className={styles.panel}>
          <h2><FactWord topic="word.profile.legal" label={t('profile.legal')} /></h2>
          <dl className={cstyles.facts}>
            <Stat
              topic="word.profile.daspo"
              label={t('profile.daspo')}
              value={
                status.daspo
                  ? t('profile.daspoUntil', { date: formatDate(status.daspo.until, language, false) })
                  : t('profile.none')
              }
            />
            <Stat topic="stat.heat" label={t('profile.heat')} value={<Figure id="me:heat" value={Math.round(status.heat)} better="lower" count />} />
            <Stat
              topic="word.profile.cases"
              label={t('profile.cases')}
              value={p.legalRecord.length === 0 ? t('profile.none') : p.legalRecord.length}
            />
          </dl>
        </div>
      </div>
      {(Object.keys(ATTRIBUTE_GROUPS) as Array<keyof typeof ATTRIBUTE_GROUPS>).map((g) => (
        <div key={g} className={styles.panel}>
          <h2>
            <FactWord topic={`word.profile.${g}`} label={t(`profile.group.${g}`)} />
          </h2>
          <ul className={cstyles.attrGrid}>
            {ATTRIBUTE_GROUPS[g].map((k) => (
              <AttributeCell key={k} t={t} attribute={k} value={p.attributes[k]} changeId={`me:${k}`} />
            ))}
          </ul>
        </div>
      ))}
      <div className={styles.panel}>
        <h2><FactWord topic="word.profile.hidden" label={t('profile.group.hidden')} /></h2>
        <p className={styles.dim}>{t('profile.hiddenHint')}</p>
        <ul className={cstyles.attrGrid}>
          {HIDDEN_KEYS.map((k) => (
            <AttributeCell key={k} t={t} attribute={k} value={null} />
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
      {!q.data && <h1 id="profile-title"><ScreenWord screen="profile" label={t('profile.title')} /></h1>}
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={q.data !== null} retry={q.retry}>
        {q.data && (
          <>
            <div className={mstyles.header}>
              <div className={styles.header}>
                <PersonFace person={{ ...q.data, name: `${q.data.firstName} ${q.data.lastName}` }} size={96} />
                <h1 id="profile-title"><ScreenWord screen="profile" label={`${q.data.firstName} ${q.data.lastName}`} /></h1>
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
            <Enter key={tab}>{tab === 'card' ? <ProfileBody p={q.data} /> : <MoneyTab />}</Enter>
          </>
        )}
      </QueryView>
    </section>
  );
}
