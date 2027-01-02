import { useTranslation } from 'react-i18next';
import type { BannedPersonView, BannedView, GestureView } from '@/sim/law/bannedViews';
import type { GestureDone } from '@/sim/law/banned';
import type { BannedTreatment } from '@/data/schemas/bannedBalance';
import { FocusButton } from '../../components/FocusButton';
import { FocusStop } from '../../components/FocusStop';
import { NameLink } from '../../components/NameLink';
import { formatCurrency, formatList } from '../../format';
import { FactWord } from '../../guide/Words';
import { gameStore, useGameActions } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { Tag } from '../media/Parts';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import { TREATMENT_MARK, sharedNotes } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import jstyles from './justice.module.css';

export const BANNED_INFO_KEY = 'banned-info';
const TONE = { supported: 'good', waiting: 'uncertain', forgotten: 'bad' } as const;
const personKey = (id: string, kind: string) => `banned-${kind}-${id}`;
const noteId = (key: string) => `banned-note-${key.split('.').at(-1)!}`;

/** How somebody with a DASPO is treated, and the last thing done for him. */
export function Treatment({ treatment, last }: { treatment: BannedTreatment; last: GestureDone | null }) {
  const { t } = useTranslation();
  return (
    <>
      <Tag mark={TREATMENT_MARK[treatment]} label={t(`bannedUi.treatment.${treatment}`)} className={jstyles[TONE[treatment]] ?? ''} />{' '}
      <span className={cstyles.sub}>
        {last ? t('bannedUi.last', { gesture: t(`bannedUi.gesture.${last.kind}`), date: last.on }) : t('bannedUi.never')}
      </span>
    </>
  );
}

function Person({ person, propose }: { person: BannedPersonView; propose: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const { id, name, until, reporting, treatment, last, gestures } = person;
  const resting = gestures.filter((g) => g.blockKey === 'error.banned.resting');
  const restId = `banned-rest-${id}`;
  const labelOf = (g: GestureView) => {
    const label = t(`bannedUi.${propose && !g.ownMoney ? 'propose' : 'do'}.${g.kind}`);
    return g.cost > 0 ? `${label} · ${formatCurrency(g.cost, language)}` : label;
  };
  return (
    <li className={styles.row} data-testid={`banned-${id}`}>
      <div className={cstyles.text}>
        <p>
          <NameLink onPress={() => uiStore.getState().openMember(id)}>{name}</NameLink>{' '}
          <span className={cstyles.small}>
            {t('bannedUi.until', { until })}
            {reporting && ` · ${t('justice.daspo.reporting')}`}
          </span>
        </p>
        <p>
          <Treatment treatment={treatment} last={last} />
        </p>
        {resting.length > 0 && (
          <p id={restId} className={cstyles.sub}>
            {t('bannedUi.resting', { gestures: formatList(resting.map((g) => t(`bannedUi.gesture.${g.kind}`)), language) })}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        {gestures.map((g) => (
          <FocusButton
            key={g.kind}
            focusKey={personKey(id, g.kind)}
            data-testid={personKey(id, g.kind)}
            aria-label={`${labelOf(g)}: ${name}`}
            aria-disabled={g.blockKey !== null}
            aria-describedby={g.blockKey === null ? undefined : resting.includes(g) ? restId : noteId(g.blockKey)}
            onPress={() => {
              if (g.blockKey === null && !gameStore.getState().busy)
                void actions.dispatch({ type: 'helpBanned', gesture: g.kind, memberId: id });
            }}
          >
            {labelOf(g)}
          </FocusButton>
        ))}
      </div>
    </li>
  );
}

/** Who is kept out of the stadiums, how the group treats them, and what can be done. Small things: no confirmation. */
export function Banned({ view }: { view: BannedView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const { mode, people, forAll, bannerWaiting, supportedDays, forgottenDays } = view;
  const kept = useKeptFocus(view, [BANNED_INFO_KEY]);
  const notes = sharedNotes(people);
  return (
    <section {...kept} className={styles.panel} aria-labelledby="justice-banned-title" data-testid="justice-banned">
      <h2 id="justice-banned-title">
        <FactWord topic="word.justice.banned" label={t('bannedUi.title')} />
      </h2>
      <ul className={styles.list}>
        <FocusStop focusKey={BANNED_INFO_KEY} className={cstyles.item} data-testid={BANNED_INFO_KEY}>
          <p>{people.length === 0 ? t('bannedUi.nobody') : t(`bannedUi.about.${mode}`)}</p>
          {people.length > 0 && <p className={cstyles.sub}>{t('bannedUi.limits', { supported: supportedDays, forgotten: forgottenDays })}</p>}
          {bannerWaiting && <p>{t('bannedUi.bannerWaiting')}</p>}
        </FocusStop>
        {forAll.map((g) => (
          <ActionRow
            key={g.kind}
            id={`banned-all-${g.kind}`}
            name={t(`bannedUi.all.${g.kind}.name`)}
            label={t(`bannedUi.${mode === 'ask' ? 'propose' : 'do'}.${g.kind}`)}
            blockedKey={g.blockKey}
            onPress={() => void actions.dispatch({ type: 'helpBanned', gesture: g.kind })}
          >
            <p className={cstyles.sub}>
              {t(`bannedUi.all.${g.kind}.hint`, { cost: formatCurrency(g.cost, language) })}
              {g.last && ` ${t('bannedUi.lastAll', { date: g.last })}`}
            </p>
          </ActionRow>
        ))}
        {notes.map(({ key, kinds }) => (
          <li key={key} id={noteId(key)} className={cstyles.sub}>
            {formatList(kinds.map((k) => t(`bannedUi.gesture.${k}`)), language)}: {t(key)}
          </li>
        ))}
        {people.map((p) => (
          <Person key={p.id} person={p} propose={mode === 'ask'} />
        ))}
      </ul>
    </section>
  );
}
