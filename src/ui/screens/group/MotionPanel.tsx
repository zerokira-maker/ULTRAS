/** Vote of no confidence, from the board (sim/career/motion.ts): how likely it is, who is with him, and the way to ask for it. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PersonRef } from '@/sim/career/views';
import { ConfirmDialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { NameLink } from '../../components/NameLink';
import { formatSeason } from '../../format';
import type { Topic } from '../../guide/rules';
import { FactWord } from '../../guide/Words';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { useSimQuery } from '../../sim/useSimQuery';
import { uiStore } from '../../uiStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import styles from '../screens.module.css';
import cstyles from '../career/career.module.css';

function People({ topic, label, list }: { topic: Topic; label: string; list: PersonRef[] }) {
  const { t } = useTranslation();
  return (
    <div>
      <dt>
        <FactWord topic={topic} label={label} />
      </dt>
      <dd>
        {list.length === 0
          ? t('motionUi.nobody')
          : list.map((m, i) => (
              <span key={m.id}>
                {i > 0 && ', '}
                <NameLink onPress={() => uiStore.getState().openMember(m.id)}>{m.name}</NameLink>
              </span>
            ))}
      </dd>
    </div>
  );
}

export function MotionPanel() {
  const { t } = useTranslation();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const { data: v } = useSimQuery((c) => c.getMotion(), [snapshot]);
  const [asking, setAsking] = useState(false);
  // The button goes away once the vote is called.
  const kept = useKeptFocus(v, ['call-motion', 'content']);
  if (!v) return null;
  const reason = v.blockers[0];
  return (
    <section {...kept} className={styles.panel} data-testid="motion">
      <h2><FactWord topic="word.group.motion" label={t('motionUi.title')} /></h2>
      <p>{v.voteOn ? t('motionUi.called', { boss: v.leader.name, date: v.voteOn }) : t('motionUi.intro', { boss: v.leader.name, days: v.voteAfterDays })}</p>
      <dl className={cstyles.stats}>
        <div>
          <dt><FactWord topic="word.group.motionChance" label={t('motionUi.chance')} /></dt>
          <dd>{t(`motionUi.chanceOf.${v.chance}`)}</dd>
        </div>
        <People topic="word.group.motionWith" label={t('motionUi.withYou')} list={v.withYou} />
        <People topic="word.group.motionAgainst" label={t('motionUi.against')} list={v.against} />
      </dl>
      {!v.voteOn && (
        <>
          {reason && <p className={styles.dim}>{t(`motionUi.blocked.${reason}`, v.requires)}</p>}
          <div className={styles.actions}>
            <FocusButton focusKey="call-motion" disabled={busy || reason !== undefined} onPress={() => setAsking(true)}>
              {t('motionUi.call')}
            </FocusButton>
          </div>
        </>
      )}
      {v.history.length > 0 && (
        <>
          <h3>{t('motionUi.history')}</h3>
          <ul className={styles.list} data-testid="motion-history">
            {v.history.map((m) => (
              <li key={m.votedOn}>
                {t(m.won ? 'motionUi.won' : 'motionUi.lost', { boss: m.leader, season: formatSeason(m.season), yes: m.yes, no: m.no })}
              </li>
            ))}
          </ul>
        </>
      )}
      {asking && (
        <ConfirmDialog
          title={t('motionUi.confirmTitle', { boss: v.leader.name })}
          body={t('motionUi.confirmBody', { boss: v.leader.name })}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            void actions.dispatch({ type: 'callMotion' });
          }}
        />
      )}
    </section>
  );
}
