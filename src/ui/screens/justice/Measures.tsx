import { useTranslation } from 'react-i18next';
import type { MeasureView, PoliticsView } from '@/sim/politics/views';
import { FocusStop } from '../../components/FocusStop';
import { formatShortDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useLanguage } from '../shared';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import jstyles from './justice.module.css';

/** Matches named on a card; the others are only counted. */
const SHOWN = 4;

function MeasureCard({ measure: m }: { measure: MeasureView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const listed = (keep: (home: boolean) => boolean) => {
    const found = m.matches.filter((x) => keep(x.home)).map((x) => `${x.opponent} (${formatShortDate(x.date, language)})`);
    return found.slice(0, SHOWN).join(', ') + (found.length > SHOWN ? ` ${t('politics.ui.more', { count: found.length - SHOWN })}` : '');
  };
  const [trips, guests] = m.bans ? [listed((home) => !home), listed((home) => home)] : ['', ''];
  const touched = m.bans ? '' : listed(() => true);
  const where = t(m.whereKey);
  return (
    <FocusStop className={`${styles.panel} ${jstyles.card}`} data-testid={`measure-${m.kind}`}>
      <h3>{t(`politics.kind.${m.kind}.name`)}</h3>
      <p>{t(`politics.kind.${m.kind}.what`)}</p>
      <p>
        {m.started
          ? t('politics.ui.inForce', { where, until: m.until, days: m.daysLeft })
          : t('politics.ui.announced', { where, from: m.from, until: m.until })}
      </p>
      <p className={cstyles.sub}>{t(`politics.why.${m.cause.kind}`, { ...m.cause })}</p>
      {trips && <p>{t('politics.ui.noTrips', { matches: trips })}</p>}
      {guests && <p>{t('politics.ui.noGuests', { matches: guests })}</p>}
      {touched && <p>{t('politics.ui.ourMatches', { matches: touched })}</p>}
    </FocusStop>
  );
}

/** What the government has decided: what, where, until when, why and what it means for us. */
export function Measures({ politics }: { politics: PoliticsView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { measures, outlook, past } = politics;
  return (
    <section className={styles.panel} aria-labelledby="justice-measures-title" data-testid="justice-measures">
      <h2 id="justice-measures-title">
        <FactWord topic="word.justice.measures" label={t('politics.ui.title')} />
      </h2>
      {measures.length === 0 ? (
        <p className={styles.dim}>{t('politics.ui.none')}</p>
      ) : (
        <ul className={jstyles.cards}>
          {measures.map((m) => (
            <MeasureCard key={m.id} measure={m} />
          ))}
        </ul>
      )}
      <p className={cstyles.sub}>{t(`politics.ui.outlook.${outlook}`)}</p>
      {past.length > 0 && (
        <p className={cstyles.sub}>
          {t('politics.ui.past', {
            list: past
              .map((m) =>
                t('politics.ui.pastItem', {
                  measure: t(`politics.kind.${m.kind}.name`),
                  from: formatShortDate(m.from, language),
                  until: formatShortDate(m.until, language),
                }),
              )
              .join(', '),
          })}
        </p>
      )}
    </section>
  );
}
