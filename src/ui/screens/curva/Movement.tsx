import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MovementCause } from '@/data/schemas/movementBalance';
import type { MovementView } from '@/sim/movement/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusStop } from '../../components/FocusStop';
import { formatList } from '../../format';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { useLanguage } from '../shared';
import { ActionRow } from '../society/ActionRow';
import { useKeptFocus } from './useKeptFocus';
import styles from '../screens.module.css';
import cstyles from './curva.module.css';

const INFO_KEY = 'movement-info';
const STOP_KEY = 'movement-stop';
const REASON_ID = 'movement-blocked';
const startKey = (cause: MovementCause) => `movement-start-${cause}`;

function Current({ current }: { current: NonNullable<MovementView['current']> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const cause = t(`movementUi.cause.${current.cause}`);
  if (current.stage === 'vote') return <p>{t('movementUi.vote', { cause })}</p>;
  return (
    <>
      <p>{t('movementUi.on', { group: current.group, cause, since: current.since, until: current.until })}</p>
      <p>
        {current.joined === 0
          ? t('movementUi.nobody')
          : t('movementUi.joined', { joined: current.joined, others: current.others, names: formatList(current.names.map((c) => c.name), language) })}
      </p>
      {current.groups.length > 0 && <p className={cstyles.sub}>{t('movementUi.withUs', { groups: formatList(current.groups, language) })}</p>}
      <p>
        {t('movementUi.pressure')}: <strong>{t(`movementUi.word.${current.pressure}`)}</strong>
      </p>
      <p>
        {t('movementUi.wear')}: <strong>{t(`movementUi.word.${current.wear}`)}</strong>
      </p>
    </>
  );
}

/** The national campaign against modern football: who is in it, how it goes, and how to start or stop it. */
export function Movement({ view, fallback }: { view: MovementView; fallback: readonly string[] }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const [asking, setAsking] = useState<MovementCause | 'stop' | null>(null);
  const kept = useKeptFocus(view, [STOP_KEY, ...view.starts.map((s) => startKey(s.cause)), INFO_KEY, ...fallback]);
  const { current, last, startBlockedKey, alone } = view;
  const close = () => setAsking(null);
  const causeOf = (cause: MovementCause) => t(`movementUi.cause.${cause}`);

  const dialog = () => {
    // Gone meanwhile: nothing to confirm.
    if (asking === null || (asking === 'stop') !== (current !== null)) return null;
    if (asking === 'stop') return { title: t('movementUi.stop.name'), body: t('movementUi.stop.confirm'), command: { type: 'withdrawMovement' } };
    return {
      title: t('movementUi.start.name', { cause: causeOf(asking) }),
      body: t(`movementUi.start.confirm.${alone ? 'alone' : 'board'}`, { cause: causeOf(asking) }),
      command: { type: 'startMovement', cause: asking },
    };
  };
  const asked = dialog();

  return (
    <>
      <section {...kept} className={styles.panel} aria-labelledby="movement-title" data-testid="movement">
        <h2 id="movement-title">
          <FactWord topic="word.curva.movement" label={t('movementUi.title')} />
        </h2>
        <ul className={styles.list}>
          <FocusStop focusKey={INFO_KEY} className={cstyles.item} data-testid="movement-info">
            {current ? <Current current={current} /> : <p>{t('movementUi.about')}</p>}
            {!current && last && (
              <p className={cstyles.sub}>{t('movementUi.last', { cause: causeOf(last.cause), outcome: t(`movementUi.outcome.${last.outcome}`), on: last.on })}</p>
            )}
          </FocusStop>
          {!current && startBlockedKey && (
            <li id={REASON_ID} className={cstyles.sub}>
              {t(startBlockedKey)}
            </li>
          )}
          {view.starts.map(({ cause, board }) => (
            <ActionRow
              key={cause}
              id={startKey(cause)}
              name={t('movementUi.start.name', { cause: causeOf(cause) })}
              label={t(`movementUi.start.${alone ? 'button' : 'propose'}`)}
              blockedKey={startBlockedKey}
              sharedReasonId={startBlockedKey ? REASON_ID : null}
              onPress={() => setAsking(cause)}
            >
              <p className={cstyles.sub}>{t(`movementUi.start.hint.${cause}`)}</p>
              <p className={cstyles.sub}>{t(`movementUi.board.${board}`)}</p>
            </ActionRow>
          ))}
          {current?.stage === 'on' && (
            <ActionRow id={STOP_KEY} name={t('movementUi.stop.name')} label={t('movementUi.stop.button')} blockedKey={current.withdrawBlockedKey} onPress={() => setAsking('stop')}>
              <p className={cstyles.sub}>{t('movementUi.stop.hint')}</p>
            </ActionRow>
          )}
        </ul>
      </section>
      {asked && (
        <ConfirmDialog
          title={asked.title}
          body={asked.body}
          onConfirm={() => {
            close();
            void actions.dispatch(asked.command);
          }}
          onCancel={close}
        />
      )}
    </>
  );
}
