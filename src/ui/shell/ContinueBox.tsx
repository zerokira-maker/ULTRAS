import { useTranslation } from 'react-i18next';
import { leaveContinue } from '../input/navigation';
import type { Snapshot } from '@/core/snapshot';
import type { MatchPlanView } from '@/sim/career/views';
import { FocusButton } from '../components/FocusButton';
import { useLate } from '../components/States';
import { formatShortDate } from '../format';
import { useLanguage } from '../screens/shared';
import { useGameActions, useGameStore } from '../store/gameStore';
import type { Appointment, ContinueState } from './logic';
import styles from './shell.module.css';

const NOTE_ID = 'continue-note';

/** Continue, what it is waiting for, and the next thing it will stop for. */
export function ContinueBox({
  snapshot,
  state,
  today,
  next,
}: {
  snapshot: Snapshot;
  state: ContinueState;
  today: MatchPlanView | null;
  next: Appointment | null;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const busy = useGameStore((s) => s.busy);
  const slow = useLate(busy);
  const actions = useGameActions();
  // Today's match goes on from Play or Simulate only (the store refuses too: C, Space and Start).
  const off = busy || state === 'match';
  const lines = (): [string, string] => {
    if (slow) return [t('shell.busy'), ''];
    if (state === 'decide') {
      const message = snapshot.inbox.find((m) => m.id === snapshot.blockedBy);
      return [t('shell.waiting'), message ? t(message.titleKey, message.params) : ''];
    }
    if (state === 'match' && today) {
      const { home, opponentName: opponent } = today;
      return [t('shell.matchToday'), `${t(home ? 'homeExt.vsHome' : 'homeExt.vsAway', { opponent })}, ${today.kickoff}`];
    }
    if (state === 'venture') return [t('ventureUi.shell.finale'), t(`ventureUi.stage.${snapshot.venture?.stage}`)];
    if (!next) return [t('shell.noAppointment'), ''];
    return [
      t('shell.next', { date: formatShortDate(next.date, language), kind: t(`agenda.${next.kind}`) }),
      t(next.labelKey, next.params),
    ];
  };
  const [title, text] = lines();
  return (
    <>
      <div id={NOTE_ID} className={styles.next} data-testid="continue-note" data-state={state}>
        <span className={styles.nextTitle}>{title}</span>
        <span className={styles.small}>{text}</span>
      </div>
      {/* Never really disabled: it would lose the focus at every press. */}
      <FocusButton
        focusKey="continue"
        variant="primary"
        className={styles.continue}
        data-state={state}
        aria-disabled={off}
        aria-busy={busy}
        aria-describedby={NOTE_ID}
        hint={{ topic: 'word.top.continue', name: t('app.continue') }}
        onArrow={leaveContinue}
        onPress={() => {
          if (!off) void actions.continueGame();
        }}
      >
        {t(state === 'venture' ? 'ventureUi.shell.button' : snapshot.blockedBy ? 'app.decide' : 'app.continue')}
      </FocusButton>
    </>
  );
}
