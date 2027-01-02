import { useTranslation } from 'react-i18next';
import type { ActiveVentureView } from '@/sim/ventures/views';
import { formatDate } from '../../format';
import { useLanguage } from '../shared';
import { alarmWord } from './logic';
import { Bar, useSay } from './Parts';
import vstyles from './ventures.module.css';

export function daysText(t: ReturnType<typeof useTranslation>['t'], days: number): string {
  return days <= 0 ? t('ventureUi.daysToday') : t('ventureUi.days', { count: days });
}

/** Evenings of the week, a dot each. */
export function Evenings({ total, left }: { total: number; left: number }) {
  const { t } = useTranslation();
  return (
    <span data-testid="venture-evenings">
      <span className={vstyles.dots} aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} data-on={i < left || undefined} />
        ))}
      </span>
      {t('ventureUi.evenings', { left, total })}
    </span>
  );
}

/** Title, time left, evenings, what the adversary knows. */
export function Head({ v }: { v: ActiveVentureView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const say = useSay();
  return (
    <div className={vstyles.head}>
      <div className={vstyles.headText}>
        <h2>{say(v.title)}</h2>
        <p className={vstyles.small}>{say(v.tagline)}</p>
      </div>
      <div className={vstyles.time}>
        <strong>{daysText(t, v.daysLeft)}</strong>
        <Bar value={v.daysTotal - v.daysLeft} total={v.daysTotal} />
        <span className={vstyles.small}>{t('ventureUi.deadlineOn', { deadline: say(v.deadline), date: formatDate(v.endsOn, language) })}</span>
      </div>
      <div className={vstyles.facts}>
        {v.stage === 'running' && <Evenings {...v.evenings} />}
        {v.counter && <span>{t('ventureUi.counter', { label: say(v.counter.label), value: v.counter.value, goal: v.counter.goal })}</span>}
        {v.stage !== 'finale' && (
          <span>
            {t('ventureUi.alarm.label')}: <strong>{t(`ventureUi.alarm.${alarmWord(v.alarm)}`)}</strong>
          </span>
        )}
      </div>
    </div>
  );
}
