import { useTranslation } from 'react-i18next';
import type { ActiveVentureView, FinaleMoveView, FinaleView } from '@/sim/ventures/views';
import { Icon, type IconName } from '../../art/icons';
import { FocusButton } from '../../components/FocusButton';
import { FocusRegion } from '../../components/FocusRegion';
import { FocusStop } from '../../components/FocusStop';
import { AIM_ICON, finaleOrder, percent } from './logic';
import { Bar, Needs, Risk, Told, useSay, type Play } from './Parts';
import styles from '../screens.module.css';
import vstyles from './ventures.module.css';

const RADIUS = 42;
const ROUND = 2 * Math.PI * RADIUS;

function Clock({ minutes, total }: { minutes: number; total: number }) {
  const { t } = useTranslation();
  const left = (percent(minutes, total) / 100) * ROUND;
  return (
    <svg className={vstyles.clock} viewBox="0 0 100 100" role="img" aria-label={t('ventureUi.finale.clock', { minutes, total })} data-testid="venture-clock">
      <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--border)" strokeWidth="9" />
      <circle
        cx="50"
        cy="50"
        r={RADIUS}
        fill="none"
        stroke={minutes * 4 <= total ? 'var(--danger)' : 'var(--accent)'}
        strokeWidth="9"
        strokeDasharray={`${left} ${ROUND}`}
        transform="rotate(-90 50 50)"
      />
      <text x="50" y="54" textAnchor="middle" fontSize="30" fontWeight="700" fill="var(--text)">
        {minutes}
      </text>
      <text x="50" y="71" textAnchor="middle" fontSize="15" fill="var(--text-dim)">
        {t('ventureUi.finale.minutes')}
      </text>
    </svg>
  );
}

function Exchange({ line: l }: { line: FinaleView['log'][number] }) {
  const { t } = useTranslation();
  const say = useSay();
  return (
    <>
      <strong className={l.how === 'ok' ? vstyles.better : vstyles.worse}>{t(`ventureUi.finale.how.${l.how}`)}</strong>
      <span className={vstyles.small}>{say(l.title)}</span>
      <p>{say(l.text)}</p>
      {l.reply && (
        <p>
          <strong>{t('ventureUi.finale.answer')}:</strong> {say(l.reply)}
        </p>
      )}
      {l.hit && (
        <span className={vstyles.worse}>
          {l.lost ? t('ventureUi.finale.lostCard', { card: say(l.lost) }) : t(`ventureUi.finale.hit.${l.hit}`)}
        </span>
      )}
    </>
  );
}

function Move({ move: m, places, onPress }: { move: FinaleMoveView; places: ActiveVentureView['places']; onPress: () => void }) {
  const { t } = useTranslation();
  const say = useSay();
  const place = places.find((p) => p.id === m.place);
  const off = m.blocked !== null || m.needs.some((n) => !n.held);
  return (
    <li>
      <FocusButton
        focusKey={`venture-finale-${m.id}`}
        className={vstyles.move}
        data-testid="venture-finale-move"
        data-move={m.id}
        aria-disabled={off || undefined}
        onPress={() => {
          if (!off) onPress();
        }}
      >
        <strong>{say(m.title)}</strong>
        <span className={vstyles.chips}>
          <span>
            <Icon name={AIM_ICON[m.aim]} size={16} />
            {t(`ventureUi.finale.aim.${m.aim}`)}
          </span>
          <Risk risk={m.risk} />
          <span>{t('ventureUi.finale.cost', { minutes: m.minutes })}</span>
          {m.again && <span>{t('ventureUi.finale.less')}</span>}
          {place && (
            <span>
              <Icon name={place.icon as IconName} size={16} />
              {say(place.name)}
            </span>
          )}
        </span>
        <Needs needs={m.needs} label={t('ventureUi.plays')} />
        {m.blocked && m.blocked !== 'cards' && <span className={vstyles.why}>{t(`error.venture.${m.blocked}`)}</span>}
      </FocusButton>
    </li>
  );
}

/** The reckoning: a move, the answer, until the goal is reached or the time is over. */
export function Finale({ v, finale: f, play }: { v: ActiveVentureView; finale: FinaleView; play: Play }) {
  const { t } = useTranslation();
  const say = useSay();
  const last = f.log[f.log.length - 1];
  const before = f.log.slice(0, -1).reverse();
  return (
    <>
      <section className={`${styles.panel} ${vstyles.pinned}`} aria-labelledby="venture-finale" data-testid="venture-meters">
        <div className={vstyles.clockRow}>
          <Clock minutes={f.minutes} total={f.totalMinutes} />
          <div>
            <h2 id="venture-finale">{say(f.title)}</h2>
            <span data-testid="venture-turn">{t('ventureUi.finale.turn', { turn: Math.min(f.log.length + 1, f.turns), turns: f.turns })}</span>
          </div>
          <div className={vstyles.meters}>
            <div>
              <div className={vstyles.meterTop}>
                <strong>{say(f.goal)}</strong>
                <span>
                  {Math.round(f.progress)} · {t('ventureUi.finale.target', { target: Math.round(f.target) })}
                </span>
              </div>
              <Bar value={f.progress} total={100} mark={f.target} />
            </div>
            <div>
              <div className={vstyles.meterTop}>
                <strong>{say(f.threatLabel)}</strong>
                <span>{Math.round(f.threat)} / 100</span>
              </div>
              <Bar value={f.threat} total={100} tone="threat" />
            </div>
          </div>
        </div>
      </section>
      <div className={`${vstyles.columns} ${vstyles.finale}`}>
        <FocusRegion focusKey="venture-exchanges" className={vstyles.side}>
          {last ? (
            <Told good={last.how === 'ok'} testId="venture-exchange">
              <h3>{t('ventureUi.finale.last')}</h3>
              <Exchange line={last} />
            </Told>
          ) : (
            <Told good testId="venture-exchange">
              <p className={vstyles.scene}>{say(f.text)}</p>
              <strong>{t('ventureUi.finale.start')}</strong>
            </Told>
          )}
          {before.length > 0 && (
            <section className={styles.panel} aria-labelledby="venture-before">
              <h3 id="venture-before">{t('ventureUi.finale.before')}</h3>
              <ul className={vstyles.plain}>
                {before.map((l, i) => (
                  <FocusStop key={before.length - i} focusKey={`venture-exchange-${before.length - i}`} className={vstyles.entry}>
                    <Exchange line={l} />
                  </FocusStop>
                ))}
              </ul>
            </section>
          )}
        </FocusRegion>
        <FocusRegion focusKey="venture-finale-moves" className={vstyles.wide}>
          <section className={styles.panel} aria-labelledby="venture-finale-title">
            <h2 id="venture-finale-title">{t('ventureUi.finale.moves')}</h2>
            <ul className={vstyles.moves}>
              {finaleOrder(f.moves).map((m) => (
                <Move key={m.id} move={m} places={v.places} onPress={() => play({ type: 'ventureFinaleMove', moveId: m.id })} />
              ))}
            </ul>
          </section>
        </FocusRegion>
      </div>
    </>
  );
}
