import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ActiveVentureView, VenturesView } from '@/sim/ventures/views';
import { ConfirmDialog } from '../components/Dialog';
import { Enter } from '../components/Enter';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import { formatDate } from '../format';
import { ScreenWord } from '../guide/Words';
import { useSimQuery } from '../sim/useSimQuery';
import { useGameStore } from '../store/gameStore';
import { QueryView } from './football/common';
import { useLanguage } from './shared';
import { Done, Outcome } from './ventures/Done';
import { Finale } from './ventures/Finale';
import { Head } from './ventures/Head';
import { freshEnd } from './ventures/logic';
import { Notebook } from './ventures/Notebook';
import { useSay, useVentureMove, type Play } from './ventures/Parts';
import { Sacrifice } from './ventures/Sacrifice';
import { Town } from './ventures/Town';
import styles from './screens.module.css';
import vstyles from './ventures/ventures.module.css';

type Tab = 'play' | 'notebook';

/** A story knocks at the door: yes, or no with its price. */
function Offer({ v, play }: { v: ActiveVentureView; play: Play }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const say = useSay();
  const gender = useGameStore((s) => s.snapshot?.protagonist.gender ?? 'm');
  const [asking, setAsking] = useState(false);
  return (
    <section className={`${styles.panel} ${styles.callout}`} aria-labelledby="venture-offer">
      <h2 id="venture-offer">{say(v.title)}</h2>
      <p className={styles.dim}>{say(v.tagline)}</p>
      <p className={vstyles.scene}>{say(v.offer)}</p>
      <p>{t('ventureUi.offer.until', { date: formatDate(v.offerUntil, language) })}</p>
      <div className={styles.actions}>
        <FocusButton focusKey="venture-accept" variant="primary" data-testid="venture-accept" onPress={() => play({ type: 'acceptVenture' })}>
          {t('ventureUi.offer.accept')}
        </FocusButton>
        <FocusButton focusKey="venture-refuse" data-testid="venture-refuse" onPress={() => setAsking(true)}>
          {t('ventureUi.offer.refuse')}
        </FocusButton>
      </div>
      {asking && (
        <ConfirmDialog
          danger
          title={t('ventureUi.offer.refuseTitle')}
          body={t('ventureUi.offer.refuseBody', { context: gender })}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            play({ type: 'refuseVenture' });
          }}
        />
      )}
    </section>
  );
}

function Drop({ play }: { play: Play }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  return (
    <div className={styles.actions}>
      <FocusButton focusKey="venture-drop" variant="danger" data-testid="venture-drop" onPress={() => setAsking(true)}>
        {t('ventureUi.drop.button')}
      </FocusButton>
      {asking && (
        <ConfirmDialog
          danger
          title={t('ventureUi.drop.title')}
          body={t('ventureUi.drop.body')}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            play({ type: 'dropVenture' });
          }}
        />
      )}
    </div>
  );
}

function Stage({ v, play }: { v: ActiveVentureView; play: Play }) {
  if (v.stage === 'sacrifice' && v.sacrifice) return <Sacrifice sacrifice={v.sacrifice} play={play} />;
  if (v.stage === 'finale' && v.finale) return <Finale v={v} finale={v.finale} play={play} />;
  return <Town v={v} play={play} />;
}

function None({ view, today }: { view: VenturesView; today: string }) {
  const { t } = useTranslation();
  const end = freshEnd(view.done, today);
  const older = view.done.filter((r) => r !== end);
  const over = view.done.length >= view.total;
  return (
    <>
      {end && <Outcome record={end} />}
      <div className={styles.panel}>
        <p>{t('ventureUi.none.lead')}</p>
        <p className={styles.dim}>{t(over ? 'ventureUi.none.over' : 'ventureUi.none.hint')}</p>
      </div>
      {older.length > 0 && <Done records={older} count={view.done.length} total={view.total} />}
    </>
  );
}

/** «Imprese»: the long stories he lives in his free evenings. */
export function VenturesScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const [tab, setTab] = useState<Tab>('play');
  const q = useSimQuery((c) => c.getVentures(), [snapshot]);
  const view = q.data;
  const play = useVentureMove(view);
  const v = view?.active ?? null;
  const going = v && v.stage !== 'offer' ? v : null;
  return (
    <section
      className={styles.screen}
      aria-labelledby="ventures-title"
      data-testid="ventures-screen"
      aria-busy={q.loading}
      data-stage={v?.stage ?? (view ? 'none' : 'loading')}
      data-evenings={v?.evenings.left}
      data-turn={v?.finale?.log.length}
    >
      <div className={styles.header}>
        <h1 id="ventures-title"><ScreenWord screen="ventures" label={t('nav.ventures')} /></h1>
        {going && (
          <div className={vstyles.tabs}>
            <OptionGroup<Tab>
              label={t('ventureUi.tabs')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'play', label: t(`ventureUi.tab.${going.stage}`) },
                { value: 'notebook', label: t('ventureUi.tab.notebook') },
              ]}
            />
          </div>
        )}
      </div>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={view !== null} retry={q.retry}>
        {view && !v && <None view={view} today={snapshot?.date ?? ''} />}
        {v?.stage === 'offer' && <Offer v={v} play={play} />}
        {going && (
          <>
            <Head v={going} />
            <Enter key={tab === 'notebook' ? tab : going.stage}>{tab === 'notebook' ? <Notebook v={going} /> : <Stage v={going} play={play} />}</Enter>
            <Drop play={play} />
          </>
        )}
      </QueryView>
    </section>
  );
}
