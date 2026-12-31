import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { REQUEST_KINDS, type RequestKind } from '@/data/schemas/clubBalance';
import type { ClubAffairsView, RequestView } from '@/sim/club/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { ActionRow } from './ActionRow';
import { requestsBlock, speakReason } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';

const SHARED_REASON_ID = 'request-shared-blocked';
const TALK_KEY = 'society-talk';
const requestKey = (kind: RequestKind) => `request-${kind}`;
export const REQUESTS_FOCUS_KEY = requestKey(REQUEST_KINDS[0]);

function RequestText({ request }: { request: RequestView }) {
  const { t } = useTranslation();
  const { kind, state, date } = request;
  return (
    <>
      <p className={cstyles.sub}>{t(`society.request.${kind}.hint`)}</p>
      {state && date && (
        <p>
          <strong>{t(`clubUi.requests.${state}`, { date })}</strong>
        </p>
      )}
      {!state && (
        <p className={cstyles.small}>
          {t('clubUi.requests.chance')}: <strong>{t(`clubUi.requests.chances.${request.chance}`)}</strong>
        </p>
      )}
    </>
  );
}

/** What the group can get from the club through the SLO, and the word to mend the relation (sez. 15). */
export function Requests({ view }: { view: ClubAffairsView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const [confirming, setConfirming] = useState<RequestKind | 'talk' | null>(null);
  const { requests, talk, slo, speaks } = view;
  const keys = [...requests.map((r) => requestKey(r.kind)), TALK_KEY];
  const kept = useKeptFocus(view, keys);
  const blocked = speaks ? requestsBlock(requests) : speakReason(view);
  const nameOf = (kind: RequestKind) => t(`society.request.${kind}.name`);
  return (
    <>
      <section
        {...kept}
        className={styles.panel}
        aria-labelledby="society-requests-title"
        data-testid="society-requests"
      >
        <h2 id="society-requests-title">
          <FactWord topic="word.society.requests" label={t('clubUi.requests.title')} />
        </h2>
        <p className={styles.dim}>{t('clubUi.requests.intro')}</p>
        {blocked && (
          <p id={SHARED_REASON_ID} className={cstyles.sub}>
            {t(blocked)}
          </p>
        )}
        <ul className={styles.list}>
          {requests.map((r) =>
            speaks && r.state === null ? (
              <ActionRow
                key={r.kind}
                id={requestKey(r.kind)}
                name={nameOf(r.kind)}
                label={t('clubUi.requests.ask')}
                blockedKey={r.blockedKey}
                sharedReasonId={blocked ? SHARED_REASON_ID : null}
                onPress={() => setConfirming(r.kind)}
              >
                <RequestText request={r} />
              </ActionRow>
            ) : (
              // Same focus key as its button: after the request the focus stays on the row.
              <FocusStop
                key={r.kind}
                focusKey={requestKey(r.kind)}
                className={cstyles.item}
                data-testid={requestKey(r.kind)}
              >
                <strong className={cstyles.name}>{nameOf(r.kind)}</strong>
                <RequestText request={r} />
              </FocusStop>
            ),
          )}
          {speaks ? (
            <ActionRow
              id={TALK_KEY}
              name={t('clubUi.talk.name')}
              label={t('clubUi.talk.button')}
              blockedKey={talk.blockedKey}
              onPress={() => setConfirming('talk')}
            >
              <p className={cstyles.sub}>{t('clubUi.talk.hint')}</p>
              {talk.blockedKey === null && (
                <p className={cstyles.small}>
                  {t('clubUi.talk.chance')}: <strong>{t(`clubUi.requests.chances.${talk.chance}`)}</strong>
                </p>
              )}
            </ActionRow>
          ) : (
            <FocusStop focusKey={TALK_KEY} className={cstyles.item} data-testid={TALK_KEY}>
              <strong className={cstyles.name}>{t('clubUi.talk.name')}</strong>
              <p className={cstyles.sub}>{t('clubUi.talk.hint')}</p>
            </FocusStop>
          )}
        </ul>
      </section>
      {/* Outside the section: its focus would count as the section's. */}
      {confirming && (
        <ConfirmDialog
          title={
            confirming === 'talk'
              ? t('clubUi.talk.button')
              : `${t('clubUi.requests.ask')}: ${nameOf(confirming)}`
          }
          body={
            confirming === 'talk'
              ? t('clubUi.talk.confirm', { name: slo.name })
              : t('clubUi.requests.confirm', { request: nameOf(confirming) })
          }
          onConfirm={() => {
            setConfirming(null);
            void actions.dispatch(
              confirming === 'talk' ? { type: 'talkToSlo' } : { type: 'askClub', kind: confirming },
            );
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}
