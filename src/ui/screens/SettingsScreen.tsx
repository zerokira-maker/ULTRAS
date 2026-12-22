import { useTranslation } from 'react-i18next';
import i18next, { LANGUAGES } from '@/i18n';
import type { AutosaveFrequency } from '@/data/schemas/balance';
import { useGameActions, useGameStore } from '../store/gameStore';
import { MATCH_SPEEDS, TEXT_SCALES, prefsStore, usePrefs } from '../prefs';
import { FocusButton } from '../components/FocusButton';
import { OptionGroup } from '../components/OptionGroup';
import styles from './screens.module.css';

const AUTOSAVE_OPTIONS: AutosaveFrequency[] = ['off', 'weekly', 'monthly'];
const CONTROL_ROWS = ['move', 'confirm', 'back', 'tabs', 'continue', 'inbox'] as const;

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
      <h1 id="settings-title">{t('settings.title')}</h1>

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
        <div className={styles.row}>
          <span>{t('settings.matchSpeed')}</span>
          <OptionGroup
            label={t('settings.matchSpeed')}
            value={prefs.matchSpeed}
            onChange={(matchSpeed) => prefsStore.getState().setPrefs({ matchSpeed })}
            options={MATCH_SPEEDS.map((s) => ({ value: s, label: t(`settings.matchSpeedOption.${s}`) }))}
          />
        </div>
      </div>

      {settings && (
        <div className={styles.panel}>
          <h2>{t('settings.game')}</h2>
          <div className={styles.row}>
            <span>{t('settings.autosaveLabel')}</span>
            <OptionGroup
              label={t('settings.autosaveLabel')}
              value={settings.autosave}
              onChange={(autosave) => void actions.dispatch({ type: 'updateSettings', settings: { autosave } })}
              options={AUTOSAVE_OPTIONS.map((f) => ({ value: f, label: t(`settings.autosave.${f}`) }))}
            />
          </div>
          <h3>{t('settings.interrupts')}</h3>
          {/* Decisions always stop Continue (core/pending.ts): no switch for them. */}
          {Object.entries(settings.interrupts)
            .filter(([reason]) => reason !== 'decision')
            .map(([reason, enabled]) => (
            <div key={reason} className={styles.row}>
              <span>{t(`interrupt.${reason}`)}</span>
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
