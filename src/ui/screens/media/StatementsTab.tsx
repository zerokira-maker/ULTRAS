import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import mediaBalance from '@/data/balance/media.json';
import type { StatementStance } from '@/data/schemas/mediaBalance';
import type { MediaView, StatementOptionView, StatementSubjectView } from '@/sim/media/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusRegion } from '../../components/FocusRegion';
import { FocusStop } from '../../components/FocusStop';
import { formatDate } from '../../format';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { uiStore, useUiStore } from '../../uiStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { useLanguage } from '../shared';
import { effectTag, openFirst, pickOpen, subjectFocusKey } from './logic';
import { Choice, Picker } from './Parts';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import mstyles from './media.module.css';

const EFFECTS = ['image', 'respect', 'club', 'heat'] as const;

function Effects({ effects }: { effects: StatementOptionView['effects'] }) {
  const { t } = useTranslation();
  return (
    <span className={mstyles.effectList}>
      {EFFECTS.map((k) => {
        const { name, mark } = effectTag(effects[k]);
        return (
          <span key={k} className={mstyles.effectRow}>
            <span>{t(`mediaUi.effectOn.${k}`)}</span>
            <strong>
              <span aria-hidden="true">{mark}</span> {t(`mediaUi.effect.${name}`)}
            </strong>
          </span>
        );
      })}
    </span>
  );
}

/** The news it answers. */
function About({ about }: { about: NonNullable<StatementSubjectView['about']> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <p className={cstyles.small} data-testid="statement-about">
      {t('mediaUi.statements.about')}: <strong>{t(about.titleKey, about.params)}</strong>{' '}
      <span className={styles.dim}>
        ({about.outlet}, {formatDate(about.date, language, false)})
      </span>
    </p>
  );
}

function Composer({ view }: { view: MediaView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const chosen = useUiStore((s) => s.media.subject);
  const [confirming, setConfirming] = useState<StatementStance | null>(null);
  const { subjects, worth } = view.statements;
  const subject = pickOpen(subjects, (x) => x.subject === chosen);
  const keys = openFirst(subjects).map((x) => subjectFocusKey(x.subject));
  const kept = useKeptFocus(view, subject ? [subjectFocusKey(subject.subject), ...keys] : keys);
  const asked = subject?.options.find((o) => o.stance === confirming);
  return (
    <>
      <section
        {...kept}
        className={styles.panel}
        aria-labelledby="media-statement-title"
        data-testid="statement-compose"
      >
        <h2 id="media-statement-title">
          <FactWord topic="word.media.statement" label={t('mediaUi.statements.composeTitle')} />
        </h2>
        {worth !== 'high' && (
          <p className={styles.notice} data-testid="statement-worth">
            {t(`mediaUi.statements.worth.${worth}`)}
          </p>
        )}
        <Picker
          id="statement-subject"
          label={t('mediaUi.statements.subjectLabel')}
          items={subjects}
          selected={subject}
          focusKeyOf={(x) => subjectFocusKey(x.subject)}
          nameOf={(x) => t(`mediaUi.subject.${x.subject}`)}
          onSelect={(x) => uiStore.setState((s) => ({ media: { ...s.media, subject: x.subject } }))}
        />
        {subject && (
          <>
            {subject.about && <About about={subject.about} />}
            <p className={cstyles.sub}>{t('mediaUi.statements.choose')}</p>
            <div className={mstyles.choices} data-testid="statement-options">
              {subject.options.map((o) => (
                <Choice
                  key={o.stance}
                  id={`statement-stance-${o.stance}`}
                  name={t(`mediaUi.stance.${o.stance}`)}
                  title={t(o.titleKey, o.params)}
                  text={t(o.bodyKey, o.params)}
                  onPress={() => setConfirming(o.stance)}
                >
                  <Effects effects={o.effects} />
                </Choice>
              ))}
            </div>
          </>
        )}
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {subject && asked && (
        <ConfirmDialog
          title={t('mediaUi.statements.confirmTitle', {
            subject: t(`mediaUi.subject.${subject.subject}`),
            stance: t(`mediaUi.stance.${asked.stance}`),
          })}
          body={t('mediaUi.statements.confirm', { days: mediaBalance.statements.pauseDays })}
          onConfirm={() => {
            setConfirming(null);
            void actions.dispatch({ type: 'issueStatement', subject: subject.subject, stance: asked.stance });
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}

function Issued({ list }: { list: MediaView['statements']['list'] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <section className={styles.panel} aria-labelledby="media-issued-title">
      <h2 id="media-issued-title">{t('mediaUi.statements.issuedTitle')}</h2>
      {list.length === 0 ? (
        <p className={styles.dim}>{t('mediaUi.statements.none')}</p>
      ) : (
        <ul className={styles.list} data-testid="media-statements">
          {list.map((s) => (
            <FocusStop key={s.id} className={mstyles.item}>
              <strong>{t(s.titleKey, s.params)}</strong>
              <span className={mstyles.meta}>
                <span>
                  {formatDate(s.date, language, false)} · {s.author}
                </span>
                <span>
                  {t(`mediaUi.subject.${s.subject}`)} · {t(`mediaUi.stance.${s.stance}`)}
                </span>
              </span>
              <span>{t(s.bodyKey, s.params)}</span>
            </FocusStop>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The official word of the group. The three stances take the whole width: they are long texts. */
export function StatementsTab({ view }: { view: MediaView }) {
  const { t } = useTranslation();
  const chosen = useUiStore((s) => s.media.subject);
  const { speaks, subjects, list } = view.statements;
  if (!view.group) return <p className={styles.dim}>{t('mediaUi.noGroup')}</p>;
  const start = pickOpen(subjects, (x) => x.subject === chosen) ?? openFirst(subjects)[0];
  return (
    <FocusRegion
      focusKey="media-statements-tab"
      className={cstyles.column}
      {...(speaks && start ? { preferredChildFocusKey: subjectFocusKey(start.subject) } : {})}
    >
      {speaks ? (
        <Composer view={view} />
      ) : (
        <p className={styles.notice} data-testid="media-statements-who">
          {t('mediaUi.statements.notYours')}
        </p>
      )}
      <Issued list={list} />
    </FocusRegion>
  );
}
