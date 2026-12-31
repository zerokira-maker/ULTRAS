import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ClubAffairsView, ClubPersonView } from '@/sim/club/views';
import { Figure } from '../../components/Figure';
import type { Topic } from '../../guide/rules';
import { FactWord } from '../../guide/Words';
import { relationBand, splitStandings } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import sstyles from './society.module.css';
import { PersonFace } from '../../art/PersonFace';

function Person({
  topic,
  title,
  person,
  wear = 'suit',
  testId,
  children,
}: {
  topic: Topic;
  title: string;
  person: ClubPersonView;
  wear?: 'suit' | 'track';
  testId: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className={`${styles.panel} ${sstyles.card}`} data-testid={testId}>
      <h2>
        <FactWord topic={topic} label={title} />
      </h2>
      <div className={sstyles.person}>
        <PersonFace person={{ id: null, name: person.name, age: person.age }} size={64} wear={wear} />
        <div>
          <p>
            <strong>{person.name}</strong>{' '}
            <span className={styles.dim}>{t('club.age', { age: person.age })}</span>
          </p>
          {person.since && <p className={cstyles.sub}>{t('clubUi.people.since', { date: person.since })}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

/** Who runs the club, who speaks for it, and how our group stands with it. */
export function People({ view }: { view: ClubAffairsView }) {
  const { t } = useTranslation();
  const { own } = splitStandings(view.groups);
  const { effects, slo } = view;
  return (
    <div className={sstyles.cards}>
      <Person topic="word.society.president" title={t('society.target.president')} person={view.president} testId="society-president" />
      <Person topic="word.society.coach" title={t('society.target.coach')} person={view.coach} wear="track" testId="society-coach" />
      <Person topic="word.society.slo" title={t('clubUi.people.slo')} person={slo} testId="society-slo">
        <p className={cstyles.small}>
          <FactWord topic="word.society.openness" label={t('clubUi.people.openness')} />: <strong>{t(`clubUi.people.opennessLevel.${slo.openness}`)}</strong>
        </p>
      </Person>
      <div className={`${styles.panel} ${sstyles.card}`} data-testid="society-relation">
        <h2>
          <FactWord topic="stat.clubRelation" label={t('clubUi.relation.title')} />
        </h2>
        {own ? (
          <p>
            <strong>{t(`clubUi.relation.band.${relationBand(own.relation)}`)}</strong> (
            <Figure id={`club:${own.groupId}`} value={own.relation} better="higher" />){' '}
            <span className={styles.dim}>{own.name}</span>
          </p>
        ) : (
          <p className={styles.dim}>{t('clubUi.relation.noGroup')}</p>
        )}
        {effects && (
          <>
            <p className={cstyles.small}>
              <FactWord topic="word.society.permits" label={t('clubUi.relation.permits')} />:{' '}
              <strong>{t(`clubUi.relation.permitsLevel.${effects.permits}`)}</strong>
            </p>
            <p className={cstyles.small}>
              <FactWord topic="word.society.gate" label={t('clubUi.relation.gate')} />: <strong>{t(`clubUi.relation.gateLevel.${effects.gate}`)}</strong>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
