import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import clubBalance from '@/data/balance/club.json';
import { CAMPAIGN_TARGETS, type CampaignTarget } from '@/data/schemas/clubBalance';
import type { CampaignView, ClubAffairsView } from '@/sim/club/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { ActionRow } from './ActionRow';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import sstyles from './society.module.css';

const { fatigue } = clubBalance.campaign;
const SHARED_REASON_ID = 'campaign-shared-blocked';
const INFO_KEY = 'campaign-info';
const PICKET_KEY = 'campaign-picket';
const END_KEY = 'campaign-end';
const startKey = (target: CampaignTarget) => `campaign-start-${target}`;

function Need({ need }: { need: CampaignView['need'] }) {
  const { t } = useTranslation();
  return (
    <p className={cstyles.small}>
      {t('clubUi.campaign.need')}: <strong>{t(`clubUi.campaign.needs.${need}`)}</strong>
    </p>
  );
}

function Pressure({ value }: { value: number }) {
  const { t } = useTranslation();
  const label = t('clubUi.campaign.pressure');
  return (
    <div>
      <div className={sstyles.meterHead}>
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div
        className={sstyles.meter}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <div className={sstyles.meterFill} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function Current({ current }: { current: NonNullable<CampaignView['current']> }) {
  const { t } = useTranslation();
  if (current.stage === 'vote') return <p>{t('clubUi.campaign.vote', { name: current.name })}</p>;
  return (
    <>
      <p>
        {t(`clubUi.campaign.on.${current.target}`, {
          group: current.group,
          name: current.name,
          date: current.since,
        })}
      </p>
      <Pressure value={current.pressure} />
      <p className={cstyles.sub}>{t('clubUi.campaign.pressureHint')}</p>
      <Need need={current.need} />
      {current.stale && (
        <p className={styles.notice} data-testid="campaign-stale">
          {t('clubUi.campaign.stale')}
        </p>
      )}
    </>
  );
}

/** The campaign against coach or president: it helps, it never decides (sez. 15). */
export function Campaign({ view }: { view: ClubAffairsView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const [confirming, setConfirming] = useState<CampaignTarget | 'picket' | 'end' | null>(null);
  const kept = useKeptFocus(view, [PICKET_KEY, startKey('coach'), INFO_KEY]);
  const { campaign, leads } = view;
  const { current, startBlockedKey } = campaign;
  const names: Record<CampaignTarget, string> = { coach: view.coach.name, president: view.president.name };
  const close = () => setConfirming(null);

  const dialog = () => {
    if (confirming === null) return null;
    if (confirming === 'coach' || confirming === 'president')
      return {
        title: t(`clubUi.campaign.start.${confirming}.name`, { name: names[confirming] }),
        body: t(`clubUi.campaign.confirm.${confirming}`, { name: names[confirming] }),
        command: { type: 'startCampaign', target: confirming },
      };
    // Gone meanwhile: nothing to confirm.
    if (!current) return null;
    const key = confirming === 'picket' ? 'picket' : current.stale ? 'endStale' : 'endFree';
    return {
      title: t(`clubUi.campaign.${confirming}.name`),
      body: t(`clubUi.campaign.confirm.${key}`, { name: current.name }),
      command: { type: confirming === 'picket' ? 'picketClub' : 'endCampaign' },
    };
  };
  const asked = dialog();

  return (
    <>
      <section
        {...kept}
        className={styles.panel}
        aria-labelledby="society-campaign-title"
        data-testid="society-campaign"
      >
        <h2 id="society-campaign-title">
          <FactWord topic="word.society.campaign" label={t('clubUi.campaign.title')} />
        </h2>
        <ul className={styles.list}>
          <FocusStop focusKey={INFO_KEY} className={sstyles.info} data-testid="campaign-info">
            {current ? (
              <Current current={current} />
            ) : (
              <>
                <p>{t('clubUi.campaign.about')}</p>
                <Need need={campaign.need} />
              </>
            )}
            {/* Every planned protest counts, with or without a campaign. */}
            <p className={cstyles.sub}>
              {t('clubUi.campaign.fatigue', { free: fatigue.free, days: fatigue.days })}
            </p>
          </FocusStop>
          {leads && !current && startBlockedKey && (
            <li id={SHARED_REASON_ID} className={cstyles.sub}>
              {t(startBlockedKey)}
            </li>
          )}
          {leads &&
            !current &&
            CAMPAIGN_TARGETS.map((target) => (
              <ActionRow
                key={target}
                id={startKey(target)}
                name={t(`clubUi.campaign.start.${target}.name`, { name: names[target] })}
                label={t('clubUi.campaign.start.button')}
                blockedKey={startBlockedKey}
                sharedReasonId={startBlockedKey ? SHARED_REASON_ID : null}
                onPress={() => setConfirming(target)}
              >
                <p className={cstyles.sub}>{t(`clubUi.campaign.start.${target}.hint`)}</p>
              </ActionRow>
            ))}
          {leads && current?.stage === 'on' && (
            <>
              <ActionRow
                id={PICKET_KEY}
                name={t('clubUi.campaign.picket.name')}
                label={t('clubUi.campaign.picket.button')}
                blockedKey={campaign.picketBlockedKey}
                onPress={() => setConfirming('picket')}
              >
                <p className={cstyles.sub}>{t('clubUi.campaign.picket.hint')}</p>
              </ActionRow>
              <ActionRow
                id={END_KEY}
                name={t('clubUi.campaign.end.name')}
                label={t('clubUi.campaign.end.button')}
                blockedKey={campaign.endBlockedKey}
                onPress={() => setConfirming('end')}
              >
                <p className={cstyles.sub}>{t(`clubUi.campaign.end.${current.stale ? 'stale' : 'free'}`)}</p>
              </ActionRow>
            </>
          )}
        </ul>
        {!leads && <p className={cstyles.sub}>{t('error.club.leaderOnly')}</p>}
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
