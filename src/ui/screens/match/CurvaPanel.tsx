import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PanelAction } from '@/data/schemas/matchdayBalance';
import type { CurvaPanelView } from '@/sim/support/views';
import { useGameActions } from '../../store/gameStore';
import { useSimQuery } from '../../sim/useSimQuery';
import { FocusButton } from '../../components/FocusButton';
import { FocusInput } from '../../components/FocusInput';
import { OptionGroup } from '../../components/OptionGroup';
import styles from '../screens.module.css';
import mstyles from './match.module.css';

/**
 * Curva panel of the match being played live (sez. 16.2). Actions are `curvaAction`
 * commands; the outcome shows up as chronicle lines (`onActed` asks the match player
 * to fetch them even when the playback is paused).
 */
export function CurvaPanel({
  refreshKey,
  onActed,
}: {
  /** Changes whenever the match moves (minute / lines shown): the panel is read again. */
  refreshKey: string;
  onActed: () => void;
}) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const [version, setVersion] = useState(0);
  const [showChants, setShowChants] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [text, setText] = useState('');
  const [topic, setTopic] = useState('support');
  const q = useSimQuery((c) => c.getCurvaPanel(), [refreshKey, version]);
  const view: CurvaPanelView | null = q.data;
  if (!view || !view.available) return null;

  const act = async (input: { action: PanelAction; chantId?: string; text?: string; topic?: string }) => {
    const res = await actions.dispatch({ type: 'curvaAction', ...input });
    if (res.ok) {
      setShowBanner(false);
      setText('');
    }
    setVersion((v) => v + 1);
    onActed();
  };

  const label = (a: CurvaPanelView['actions'][number]): string => {
    const parts = [t(`matchday.panel.action.${a.action}`)];
    if (a.energy > 0) parts.push(t('matchday.panel.energyCost', { value: Math.round(a.energy) }));
    if (a.cooldown > 0) parts.push(t('matchday.panel.cooldown', { minutes: a.cooldown }));
    return parts.join(' · ');
  };
  const nextChant = view.chants.find((c) => c.next);

  return (
    <div className={styles.panel} data-testid="curva-panel">
      <h2>{t('matchday.panel.title')}</h2>
      {view.forbidden ? (
        <p className={styles.dim}>{t('matchday.noAccess')}</p>
      ) : (
        <>
          <p className={styles.dim}>
            {t('matchday.panel.status', { energy: view.energy, level: view.level, tension: view.tension })}
          </p>
          {view.rivalChantActive && (
            <p className={styles.notice} role="status">
              {t('matchday.panel.rivalChant')}
            </p>
          )}
          <div className={styles.list}>
            {view.actions.map((a) => {
              if (a.action === 'chant') {
                return (
                  <div key={a.action} className={styles.list}>
                    <FocusButton
                      variant="primary"
                      disabled={a.blocked !== null || !nextChant}
                      onPress={() => void act({ action: 'chant' })}
                    >
                      {label(a)}
                      {nextChant ? ` · ${t(`chant.${nextChant.id}.name`)}` : ''}
                    </FocusButton>
                    <FocusButton
                      aria-expanded={showChants}
                      onPress={() => setShowChants((v) => !v)}
                    >
                      {t('matchday.panel.library')}
                    </FocusButton>
                    {showChants &&
                      view.chants.map((c) => (
                        <FocusButton
                          key={c.id}
                          disabled={c.blocked !== null}
                          onPress={() => void act({ action: 'chant', chantId: c.id })}
                        >
                          {t(`chant.${c.id}.name`)} · {t('matchday.panel.knowledge', { value: c.knowledge })} ·{' '}
                          {t('matchday.panel.energyCost', { value: c.energy })}
                          {c.offensive ? ` · ${t('matchday.setlist.offensive')}` : ''}
                        </FocusButton>
                      ))}
                  </div>
                );
              }
              if (a.action === 'banner') {
                return (
                  <div key={a.action} className={styles.list}>
                    <FocusButton
                      aria-expanded={showBanner}
                      disabled={a.blocked !== null}
                      onPress={() => setShowBanner((v) => !v)}
                    >
                      {label(a)} ({t(`matchday.hint.${a.risk}`)})
                    </FocusButton>
                    {showBanner && (
                      <>
                        <label htmlFor="live-banner-text">{t('matchday.panel.bannerText')}</label>
                        <FocusInput
                          id="live-banner-text"
                          focusKey="live-banner-text"
                          value={text}
                          maxLength={view.bannerLength}
                          onChange={(e) => setText(e.target.value)}
                        />
                        <OptionGroup<string>
                          label={t('matchday.banners.topic')}
                          options={view.topics.map((x) => ({
                            value: x.topic,
                            label: `${t(`matchday.topic.${x.topic}`)} (${t(`matchday.hint.${x.risk}`)})`,
                          }))}
                          value={topic}
                          onChange={setTopic}
                        />
                        <FocusButton
                          variant="primary"
                          disabled={text.trim() === ''}
                          onPress={() => void act({ action: 'banner', text, topic })}
                        >
                          {t('matchday.panel.bannerSend')}
                        </FocusButton>
                      </>
                    )}
                  </div>
                );
              }
              return (
                <FocusButton
                  key={a.action}
                  variant={a.action === 'pyro' ? 'danger' : 'default'}
                  disabled={a.blocked !== null}
                  aria-label={`${label(a)}${a.risk !== 'low' ? ` (${t('matchday.panel.risk', { risk: t(`matchday.hint.${a.risk}`) })})` : ''}`}
                  onPress={() => void act({ action: a.action })}
                >
                  <span className={mstyles.actionLabel}>
                    {label(a)}
                    {a.risk !== 'low' ? ` · ${t(`matchday.hint.${a.risk}`)}` : ''}
                  </span>
                </FocusButton>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
