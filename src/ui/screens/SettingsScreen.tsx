import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18next, { LANGUAGES } from '@/i18n';
import type { AutosaveFrequency } from '@/data/schemas/balance';
import type { SoundName } from '@/data/schemas/presentation';
import { speaker } from '@/render/audio/speaker';
import { useGameActions, useGameStore } from '../store/gameStore';
import {
  EFFECT_LEVELS,
  MATCH_SPEEDS,
  MATCH_VIEWS,
  MOTIONS,
  SHOT_VIEWS,
  QUALITIES,
  SOUND_STATES,
  TEXT_SCALES,
  VOLUME_PREFS,
  prefsStore,
  stepVolume,
  usePrefs,
  type ChoicePrefs,
  type VolumePref,
} from '../prefs';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import type { Topic } from '../guide/rules';
import { FactWord, ScreenWord } from '../guide/Words';
import { useSpeakerPrefs } from './match/useMatchSound';
import styles from './screens.module.css';

const AUTOSAVE_OPTIONS: AutosaveFrequency[] = ['off', 'weekly', 'monthly'];
const CONTROL_ROWS = ['move', 'confirm', 'back', 'explain', 'tabs', 'continue', 'inbox', 'mute'] as const;

const PREF_TOPIC: Partial<Record<keyof ChoicePrefs, Topic>> = {
  motion: 'word.settings.motion',
  quality: 'word.settings.quality',
  effects: 'word.settings.effects',
};

/** One preference of the interface: its name and the choices. */
function PrefRow<K extends keyof ChoicePrefs>({ name, options }: { name: K; options: readonly ChoicePrefs[K][] }) {
  const { t } = useTranslation();
  const value = usePrefs((s) => s[name]);
  const label = t(`settings.${name as string}`);
  const topic = PREF_TOPIC[name];
  return (
    <div className={styles.row}>
      <span>{topic ? <FactWord topic={topic} label={label} /> : label}</span>
      <OptionGroup<ChoicePrefs[K]>
        label={label}
        value={value}
        onChange={(v) => prefsStore.getState().setPrefs({ [name]: v })}
        options={options.map((o) => ({ value: o, label: t(`settings.${name as string}Option.${o as string}`) }))}
      />
    </div>
  );
}

/** One volume: down, how loud it is, up. */
function VolumeRow({ name }: { name: VolumePref }) {
  const { t } = useTranslation();
  const value = usePrefs((s) => s[name]);
  const label = t(`settings.${name}`);
  const step = (direction: 1 | -1) => prefsStore.getState().setPrefs({ [name]: stepVolume(value, direction) });
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <div className={styles.stepper} role="group" aria-label={label}>
        {/* At the end of the scale the button stays there: the focus of a controller is on it. */}
        <FocusButton aria-label={t('settings.volumeDown', { name: label })} onPress={() => step(-1)}>
          −
        </FocusButton>
        <output aria-live="polite">{value}</output>
        <FocusButton aria-label={t('settings.volumeUp', { name: label })} onPress={() => step(1)}>
          +
        </FocusButton>
      </div>
    </div>
  );
}

/** Sound of the match: on or off, volumes, and a check that says what is being played. */
function SoundPanel() {
  const { t } = useTranslation();
  const on = usePrefs((s) => s.sound) === 'on';
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState<SoundName | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useSpeakerPrefs();

  const end = () => {
    stop.current?.();
    stop.current = null;
    setPlaying(false);
    setStep(null);
  };
  const start = () => {
    setPlaying(true);
    stop.current = speaker.check((what) => (what ? setStep(what) : end()));
  };
  useEffect(() => () => stop.current?.(), []);
  useEffect(() => {
    if (!on && stop.current) end();
  }, [on]);

  return (
    <div className={styles.panel}>
      <h2>{t('settings.soundTitle')}</h2>
      <PrefRow name="sound" options={SOUND_STATES} />
      {VOLUME_PREFS.map((name) => (
        <VolumeRow key={name} name={name} />
      ))}
      <div className={styles.row}>
        <span role="status" data-testid="sound-check">
          {step ? t(`settings.soundStep.${step}`) : t('settings.soundCheckHint')}
        </span>
        <FocusButton disabled={!on} onPress={playing ? end : start}>
          {t(playing ? 'settings.soundCheckStop' : 'settings.soundCheck')}
        </FocusButton>
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const { t } = useTranslation();
  const prefs = usePrefs((s) => s);
  const settings = useGameStore((s) => s.snapshot?.settings ?? null);
  const actions = useGameActions();

  const setLanguage = (language: (typeof LANGUAGES)[number]) => {
    prefsStore.getState().setPrefs({ language });
    void i18next.changeLanguage(language);
  };

  return (
    <section className={styles.screen} aria-labelledby="settings-title">
      <h1 id="settings-title"><ScreenWord screen="settings" label={t('settings.title')} /></h1>

      <div className={styles.panel}>
        <h2>{t('settings.interface')}</h2>
        <div className={styles.row}>
          <span>{t('settings.language')}</span>
          <OptionGroup
            label={t('settings.language')}
            value={prefs.language}
            onChange={setLanguage}
            options={LANGUAGES.map((l) => ({ value: l, label: t(`settings.languageName.${l}`) }))}
          />
        </div>
        <div className={styles.row}>
          <span>{t('settings.textSize')}</span>
          <OptionGroup
            label={t('settings.textSize')}
            value={prefs.textScale}
            onChange={(textScale) => prefsStore.getState().setPrefs({ textScale })}
            options={TEXT_SCALES.map((s) => ({ value: s, label: t(`settings.textSizeOption.${s}`) }))}
          />
        </div>
        <PrefRow name="motion" options={MOTIONS} />
      </div>

      <div className={styles.panel}>
        <h2>{t('settings.match')}</h2>
        <PrefRow name="matchView" options={MATCH_VIEWS} />
        <PrefRow name="shotView" options={SHOT_VIEWS} />
        <PrefRow name="matchSpeed" options={MATCH_SPEEDS} />
        <PrefRow name="quality" options={QUALITIES} />
        <PrefRow name="effects" options={EFFECT_LEVELS} />
      </div>

      <SoundPanel />

      {settings && (
        <div className={styles.panel}>
          <h2>{t('settings.game')}</h2>
          <div className={styles.row}>
            <span><FactWord topic="word.settings.autosave" label={t('settings.autosaveLabel')} /></span>
            <OptionGroup
              label={t('settings.autosaveLabel')}
              value={settings.autosave}
              onChange={(autosave) => void actions.dispatch({ type: 'updateSettings', settings: { autosave } })}
              options={AUTOSAVE_OPTIONS.map((f) => ({ value: f, label: t(`settings.autosave.${f}`) }))}
            />
          </div>
          <h3><FactWord topic="word.settings.interrupts" label={t('settings.interrupts')} /></h3>
          {/* Decisions always stop Continue (core/pending.ts): no switch for them. */}
          {Object.entries(settings.interrupts)
            .filter(([reason]) => reason !== 'decision')
            .map(([reason, enabled]) => (
            <div key={reason} className={styles.row}>
              <span><FactWord topic={`word.settings.${reason}`} label={t(`interrupt.${reason}`)} /></span>
              <FocusButton
                role="switch"
                aria-checked={enabled}
                aria-label={t(`interrupt.${reason}`)}
                selected={enabled}
                onPress={() =>
                  void actions.dispatch({
                    type: 'updateSettings',
                    settings: { interrupts: { [reason]: !enabled } },
                  })
                }
              >
                {enabled ? t('common.on') : t('common.off')}
              </FocusButton>
            </div>
          ))}
        </div>
      )}

      <div className={styles.panel}>
        <h2>{t('settings.controls')}</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t('controls.action')}</th>
              <th>{t('controls.keyboard')}</th>
              <th>{t('controls.gamepad')}</th>
            </tr>
          </thead>
          <tbody>
            {CONTROL_ROWS.map((row) => (
              <tr key={row}>
                <td>{t(`controls.${row}.label`)}</td>
                <td>{t(`controls.${row}.keyboard`)}</td>
                <td>{t(`controls.${row}.gamepad`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
