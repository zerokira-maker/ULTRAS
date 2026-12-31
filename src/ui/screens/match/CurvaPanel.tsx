import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { PANEL_ACTIONS, type PanelAction } from '@/data/schemas/matchdayBalance';
import type { Deed } from '@/data/schemas/powersBalance';
import type { CurvaPanelView } from '@/sim/support/views';
import { useGameActions } from '../../store/gameStore';
import { FocusButton, type HintText } from '../../components/FocusButton';
import { FocusInput } from '../../components/FocusInput';
import { FocusRegion } from '../../components/FocusRegion';
import { OptionGroup } from '../../components/OptionGroup';
import { FactWord } from '../../guide/Words';
import { useBackHandler } from '../../input/back';
import styles from '../screens.module.css';
import mstyles from './match.module.css';
import { Icon } from '../../art/icons';
import { ACTION_ICON, DEED_ICON } from '../../art/iconMap';

type Menu = 'chants' | 'banner';
const TOGGLE_KEY: Record<Menu, string> = { chants: 'curva-chants', banner: 'curva-banner' };
const MENU_CLOSE = 'curva-menu-close';

/**
 * Curva panel of the match being played live (sez. 16.2). Actions are `curvaAction`
 * commands; the outcome shows up as chronicle lines (`onActed` asks the match player
 * to fetch them even when the playback is paused). Chants and the banner are picked
 * in a menu opened over the commands: the match waits while it is open (`onMenu`).
 * First what he does himself (`matchDeed`), then what he orders, or can only propose:
 * what is not up to his role is not there (sim/career/powers.ts).
 */
export function CurvaPanel({
  view,
  onActed,
  onMenu,
  waiting,
}: {
  view: CurvaPanelView;
  onActed: () => void;
  onMenu: (open: boolean) => void;
  /** A shot is being shown: nothing can be ordered until the match goes on. */
  waiting: boolean;
}) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [text, setText] = useState('');
  const [topic, setTopic] = useState('support');

  useEffect(() => {
    onMenu(menu !== null);
  }, [menu, onMenu]);
  useEffect(() => () => onMenu(false), [onMenu]);

  // The focus goes back to the button that opened the menu (enabled again only once it is closed).
  const opened = useRef<Menu | null>(null);
  useEffect(() => {
    if (menu === null && opened.current) void setFocus(TOGGLE_KEY[opened.current]);
    opened.current = menu;
  }, [menu]);
  const close = () => setMenu(null);
  const act = async (input: { action: PanelAction; chantId?: string; text?: string; topic?: string }) => {
    const res = await actions.dispatch({ type: 'curvaAction', ...input });
    if (res.ok && input.action === 'banner') setText('');
    onActed();
  };
  /** A choice made in a menu closes it: the match goes on. */
  const pick = (input: Parameters<typeof act>[0]) => {
    close();
    void act(input);
  };

  /** Under an open menu the commands are only there to keep the place: nothing to stop on. */
  const explained = (hint: HintText) => (menu === null ? { hint } : {});

  const doIt = async (deed: Deed) => {
    await actions.dispatch({ type: 'matchDeed', deed });
    onActed();
  };
  const label = (a: CurvaPanelView['actions'][number]): string => {
    const name = t(`matchday.panel.action.${a.action}`);
    const parts = [a.right === 'ask' ? t('matchday.panel.propose', { action: name }) : name];
    if (a.energy > 0) parts.push(t('matchday.panel.energyCost', { value: Math.round(a.energy) }));
    if (a.cooldown > 0) parts.push(t('matchday.panel.cooldown', { minutes: a.cooldown }));
    return parts.join(' · ');
  };
  const setPace = async (pace: 'push' | 'normal' | 'save') => {
    await actions.dispatch({ type: 'curvaPace', pace: pace === 'normal' ? null : pace });
    onActed();
  };
  const nextChant = view.chants.find((c) => c.next);
  const firstChant = view.chants.find((c) => c.blocked === null);

  const off = menu !== null || waiting;

  return (
    <div className={`${styles.panel} ${mstyles.box} ${mstyles.commands}`} data-testid="curva-panel">
      <h2><FactWord topic="word.match.panel" label={t('matchday.panel.title')} /></h2>
      {!view.there && <p className={styles.dim}>{t(view.actions.some((a) => a.right === 'direct') ? 'matchday.panel.fromHome' : 'matchday.panel.idle')}</p>}
      {(view.there || view.actions.some((a) => a.right === 'direct')) && (
        // Hidden, not removed, under an open menu: the focus can come back to where it was.
        <div className={mstyles.commandGrid} style={menu ? { visibility: 'hidden' } : undefined}>
          {view.canPace && (
            <div className={mstyles.paceRow}>
              <OptionGroup
                label={t('matchday.panel.paceTitle')}
                disabled={off}
                options={(['save', 'normal', 'push'] as const).map((pace) => ({
                  value: pace,
                  label: t(`matchday.panel.pace.${pace}`),
                  topic: `word.match.${pace}` as const,
                }))}
                value={view.pace ?? 'normal'}
                onChange={(pace) => void setPace(pace)}
              />
            </div>
          )}
          {view.there && (
            <div className={mstyles.deedRow} role="group" aria-label={t('matchday.panel.inPerson')}>
              {view.deeds.map((d) => (
                <FocusButton
                  key={d.deed}
                  className={mstyles.command}
                  disabled={off || d.blocked !== null}
                  {...explained({ topic: `word.match.${d.deed}`, name: t(`matchday.panel.deed.${d.deed}`) })}
                  onPress={() => void doIt(d.deed)}
                >
                  <Icon name={DEED_ICON[d.deed]} size={18} />
                  <span>
                  {[
                    t(`matchday.panel.deed.${d.deed}`),
                    ...(d.cooldown > 0 ? [t('matchday.panel.cooldown', { minutes: d.cooldown })] : []),
                    ...(d.left !== null ? [t('matchday.panel.times', { count: d.left })] : []),
                  ].join(' · ')}
                  </span>
                </FocusButton>
              ))}
            </div>
          )}
          {view.actions.map((a) => {
            if (a.action === 'chant') {
              return (
                <div key={a.action} className={mstyles.chantRow}>
                  <FocusButton
                    variant="primary"
                    className={mstyles.command}
                    disabled={off || a.blocked !== null || !nextChant}
                    {...explained({ topic: 'word.match.chant', name: t('matchday.panel.action.chant') })}
                    onPress={() => void act({ action: 'chant' })}
                  >
                    <Icon name={ACTION_ICON.chant} size={18} />
                    <span>
                      {label(a)}
                      {nextChant ? ` · ${t(`chant.${nextChant.id}.name`)}` : ''}
                    </span>
                  </FocusButton>
                  <FocusButton
                    focusKey={TOGGLE_KEY.chants}
                    className={mstyles.command}
                    aria-expanded={menu === 'chants'}
                    // Time stands still in the menu: opening it with nothing to pick would be a dead end.
                    disabled={off || view.chants.every((c) => c.blocked !== null)}
                    {...explained({ topic: 'word.plan.library', name: t('matchday.panel.library') })}
                    onPress={() => setMenu('chants')}
                  >
                    {t('matchday.panel.library')} <span aria-hidden="true">▾</span>
                  </FocusButton>
                </div>
              );
            }
            const banner = a.action === 'banner';
            const risk = a.risk !== 'low' ? t('matchday.panel.risk', { risk: t(`matchday.hint.${a.risk}`) }) : null;
            return (
              <FocusButton
                key={a.action}
                {...(banner ? { focusKey: TOGGLE_KEY.banner, 'aria-expanded': menu === 'banner' } : {})}
                className={mstyles.command}
                variant={a.action === 'pyro' ? 'danger' : 'default'}
                disabled={off || a.blocked !== null}
                {...explained({ topic: `word.match.${a.action}`, name: t(`matchday.panel.action.${a.action}`) })}
                onPress={() => (banner ? setMenu('banner') : void act({ action: a.action }))}
              >
                <Icon name={ACTION_ICON[a.action]} size={18} />
                <span>
                  {label(a)}
                  {risk ? ` · ${risk}` : ''}
                  {banner && <span aria-hidden="true"> ▾</span>}
                </span>
              </FocusButton>
            );
          })}
        </div>
      )}

      {menu === 'chants' && (
        <PanelMenu
          title={t('matchday.panel.chantMenu')}
          first={firstChant ? `curva-chant-${firstChant.id}` : MENU_CLOSE}
          onClose={close}
        >
          <div className={mstyles.menuList}>
            {view.chants.map((c) => (
              <FocusButton
                key={c.id}
                focusKey={`curva-chant-${c.id}`}
                className={mstyles.menuItem}
                disabled={c.blocked !== null}
                onPress={() => pick({ action: 'chant', chantId: c.id })}
              >
                <strong>{t(`chant.${c.id}.name`)}</strong>
                <span className={styles.dim}>
                  {t('matchday.panel.knowledge', { value: c.knowledge })} ·{' '}
                  {t('matchday.panel.energyCost', { value: c.energy })}
                  {c.offensive ? ` · ${t('matchday.setlist.offensive')}` : ''}
                  {c.ago !== null ? ` · ${t('matchday.panel.ago', { minutes: c.ago })}` : ''}
                </span>
              </FocusButton>
            ))}
          </div>
        </PanelMenu>
      )}
      {menu === 'banner' && (
        <PanelMenu title={t('matchday.panel.action.banner')} first="live-banner-text" onClose={close}>
          <div className={mstyles.menuList}>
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
                topic: `word.plan.topic.${x.topic}` as const,
              }))}
              value={topic}
              onChange={setTopic}
            />
            <FocusButton
              variant="primary"
              disabled={text.trim() === ''}
              onPress={() => pick({ action: 'banner', text, topic })}
            >
              {t('matchday.panel.bannerSend')}
            </FocusButton>
          </div>
        </PanelMenu>
      )}
    </div>
  );
}

/** How the last action went, and why. Always there and always as tall: the commands under it must not move. */
export function LastAction({ last, rivals }: { last: CurvaPanelView['last']; rivals: boolean }) {
  const { t } = useTranslation();
  const name = (r: NonNullable<CurvaPanelView['last']>) =>
    r.chantId
      ? t(`chant.${r.chantId}.name`)
      : t(`matchday.panel.${(PANEL_ACTIONS as readonly string[]).includes(r.action) ? 'action' : 'deed'}.${r.action}`);
  return (
    <div className={mstyles.last} data-testid="curva-last" role="status">
      {rivals ? (
        <p className={mstyles.alert}>{t('matchday.panel.rivalChant')}</p>
      ) : (
        <FactWord topic="word.match.last" label={t('matchday.panel.last.title')} />
      )}
      {last ? (
        <>
          <p>
            {last.minute}′ · <strong>{name(last)}</strong>
            {last.outcome === 'ok' && (
              <>
                {' '}· <span className={mstyles[last.verdict]}>{t(`matchday.panel.last.verdict.${last.verdict}`)}</span> ·{' '}
                {t('matchday.panel.last.points', { value: `${last.gained > 0 ? '+' : last.gained < 0 ? '−' : ''}${Math.abs(Math.round(last.gained))}` })}
              </>
            )}
          </p>
          <p>
            {last.reasons.map((r) => (
              <span key={r.key}>
                <span className={r.good ? mstyles.good : mstyles.poor} aria-hidden="true">{r.good ? '▲' : '▼'}</span>{' '}
                {t(`matchday.panel.last.reason.${r.key}.${r.good ? 'good' : 'bad'}`)}{' '}
              </span>
            ))}
            {last.team && <strong>{t(`matchday.panel.last.team.${last.team}`)}</strong>}
          </p>
        </>
      ) : (
        <p className={styles.dim}>{t('matchday.panel.last.none')}</p>
      )}
    </div>
  );
}

/** Mounted only while open: takes the focus, and back closes it before anything else. */
function PanelMenu({
  title,
  first,
  onClose,
  children,
}: {
  title: string;
  /** Focus key of the control to start from. */
  first: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  useBackHandler(onClose);
  return (
    <FocusRegion
      focusKey="curva-menu"
      className={mstyles.menu}
      boundary
      autoFocus
      preferredChildFocusKey={first}
      role="dialog"
      aria-label={title}
    >
      <div className={mstyles.menuHead}>
        <span>
          <strong>{title}</strong> <span className={styles.dim}>· {t('matchday.panel.menuPaused')}</span>
        </span>
        <FocusButton focusKey={MENU_CLOSE} onPress={onClose}>
          {t('common.close')}
        </FocusButton>
      </div>
      {children}
    </FocusRegion>
  );
}
