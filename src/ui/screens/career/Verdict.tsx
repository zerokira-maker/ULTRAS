import { useTranslation } from 'react-i18next';
import type { CandidacyVerdict } from '@/sim/career/types';
import { useSimQuery } from '../../sim/useSimQuery';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import styles from '../screens.module.css';

/** Names shown for each side: the assembly can be long. */
const SHOWN = 4;

/** Who was for him, who was not, and what he lacks. */
export function VerdictVoices({ verdict }: { verdict: CandidacyVerdict }) {
  const { t } = useTranslation();
  return (
    <ul className={styles.list} data-testid="verdict">
      {(['yes', 'no'] as const)
        .filter((side) => verdict[side].length > 0)
        .map((side) => (
          <FocusStop key={side}>
            <strong>{t(`verdict.${side}`, { count: verdict[side].length })}</strong>{' '}
            {verdict[side]
              .slice(0, SHOWN)
              .map((v) => `${v.name} (${t(`verdict.why.${v.why}.${side}`)})`)
              .join(', ')}
            {verdict[side].length > SHOWN && ` ${t('verdict.more', { count: verdict[side].length - SHOWN })}`}
          </FocusStop>
        ))}
      {verdict.lacks.length > 0 && (
        <FocusStop>
          <strong>{t('verdict.lacks')}</strong> {verdict.lacks.map((k) => t(`verdict.lack.${k}`)).join(' ')}
        </FocusStop>
      )}
    </ul>
  );
}

export function VerdictPanel({ id }: { id: string }) {
  const { t } = useTranslation();
  const verdict = useSimQuery((c) => c.getCareerOptions(), [id]).data?.verdicts.find((v) => v.id === id);
  if (!verdict) return null;
  return (
    <section>
      <h3><FactWord topic="word.career.verdict" label={t('verdict.title')} /></h3>
      <VerdictVoices verdict={verdict} />
    </section>
  );
}
