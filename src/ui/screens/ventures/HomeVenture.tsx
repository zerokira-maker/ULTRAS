import { useTranslation } from 'react-i18next';
import { FocusButton } from '../../components/FocusButton';
import { useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useSimQuery } from '../../sim/useSimQuery';
import { daysText, Evenings } from './Head';
import { finaleWaits } from './logic';
import { useSay } from './Parts';
import styles from '../screens.module.css';
import vstyles from './ventures.module.css';

/** Home: the story under way, where there is one. */
export function HomeVenture() {
  const on = useGameStore((s) => s.snapshot?.venture != null);
  return on ? <Panel /> : null;
}

function Panel() {
  const { t } = useTranslation();
  const say = useSay();
  const snapshot = useGameStore((s) => s.snapshot);
  const v = useSimQuery((c) => c.getVentures(), [snapshot]).data?.active;
  if (!v) return null;
  return (
    <section className={styles.ask} data-testid="home-venture" aria-labelledby="home-venture">
      <div>
        <h2 id="home-venture">{t('ventureUi.home.title', { title: say(v.title) })}</h2>
        <span className={vstyles.facts}>
          <strong>{t(`ventureUi.stage.${v.stage}`)}</strong>
          {v.stage !== 'offer' && <span>{daysText(t, v.daysLeft)}</span>}
          {v.stage === 'running' && <Evenings {...v.evenings} />}
        </span>
      </div>
      <FocusButton focusKey="home-venture-open" variant={finaleWaits(v) || v.stage === 'offer' ? 'primary' : 'default'} onPress={() => uiStore.getState().setScreen('ventures')}>
        {t('ventureUi.home.open')}
      </FocusButton>
    </section>
  );
}
