import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gameStore, useGameActions, useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { Dropdown } from '../../components/Dropdown';
import { FocusButton } from '../../components/FocusButton';
import { FocusInput } from '../../components/FocusInput';
import { OptionGroup } from '../../components/OptionGroup';
import { FactWord } from '../../guide/Words';
import { parseSeed, randomSeed } from '../../seed';
import { ClubPicker } from '../football/ClubPicker';
import {
  DEFAULT_AGE, AGE_RANGE,
  IDEOLOGY_AXES,
  buildSetup,
  canHavePartner,
  characterError,
  defaultForm,
  neighbourhoodChoices,
  neighbourhoodZoneKey,
  occupationFitsAge,
  occupationIds,
  parseAge,
  type IntensityLevel,
  type NewGameForm as Form,
} from './logic';
import styles from '../screens.module.css';
import cstyles from './career.module.css';
import { clubColors } from '../../art/ClubCrest';
import { Face } from '../../art/Face';
import { Icon } from '../../art/icons';
import { ownFaceId } from '../../art/PersonFace';

const STEPS = ['club', 'character', 'orientation'] as const;
type Step = (typeof STEPS)[number];

/** Stepped new game form: club + seed, character, political orientation (a game mechanic, sez. 14.1). */
export function NewGameForm() {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const errorKey = useGameStore((s) => s.errorKey);
  const [step, setStep] = useState<Step>('club');
  const [seedText, setSeedText] = useState(() => String(randomSeed()));
  const [form, setForm] = useState<Form>(defaultForm);
  const seed = parseSeed(seedText);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const age = parseAge(form.ageText);
  const charError = characterError(form);
  const stepIndex = STEPS.indexOf(step);
  const hoods = neighbourhoodChoices(form);

  const canNext =
    (step === 'club' && seed !== null && form.clubId !== null) || (step === 'character' && charError === null);

  const goBack = () => {
    if (stepIndex === 0) uiStore.getState().setStartView('menu');
    else setStep(STEPS[stepIndex - 1] as Step);
  };

  const begin = async () => {
    if (seed === null || form.clubId === null || charError !== null) return;
    await actions.newGame(seed, buildSetup(form));
    if (gameStore.getState().snapshot) {
      uiStore.getState().setScreen('home');
      uiStore.getState().setStartView('menu');
    }
  };

  const nav = (
    <div className={styles.actions}>
      <FocusButton focusKey="start-back" onPress={goBack}>
        {t('common.back')}
      </FocusButton>
      {step === 'orientation' ? (
        <FocusButton
          focusKey="start-begin"
          variant="primary"
          disabled={seed === null || form.clubId === null || charError !== null || busy}
          onPress={() => void begin()}
        >
          {t('start.begin')}
        </FocusButton>
      ) : (
        <FocusButton focusKey="start-next" variant="primary" disabled={!canNext} onPress={() => setStep(STEPS[stepIndex + 1] as Step)}>
          {t('newGame.next')}
        </FocusButton>
      )}
    </div>
  );

  return (
    <div className={`${styles.center} ${styles.newGame}`}>
      <h1>{t('start.newGameTitle')}</h1>
      <ol className={cstyles.steps} aria-label={t('newGame.steps')}>
        {STEPS.map((s, i) => (
          <li key={s} className={s === step ? cstyles.stepCurrent : undefined} aria-current={s === step ? 'step' : undefined}>
            {i + 1}. {t(`newGame.step.${s}`)}
          </li>
        ))}
      </ol>
      {errorKey && (
        <p role="alert" className={styles.notice}>
          {t(errorKey)}
        </p>
      )}

      {step === 'club' && (
        <>
          <ClubPicker selectedId={form.clubId} onSelect={(c) => setForm((f) => ({ ...f, clubId: c.id, neighbourhood: '' }))}
            aside={
          <div className={styles.formRow}>
            <label htmlFor="seed-input">{t('start.seed')}</label>
            <FocusInput
              id="seed-input"
              focusKey="seed-input"
              inputMode="numeric"
              value={seedText}
              aria-invalid={seed === null}
              aria-describedby="seed-hint"
              onChange={(e) => setSeedText(e.target.value)}
            />
            <p id="seed-hint" className={styles.dim}>
              {seed === null ? t('start.seedInvalid') : t('start.seedHint')}
            </p>
            <p className={styles.dim}>{t('start.seedPadHint')}</p>
            <FocusButton focusKey="seed-random" onPress={() => setSeedText(String(randomSeed()))}>
              {t('start.randomSeed')}
            </FocusButton>
          </div>
            }
          >
            {nav}
          </ClubPicker>
        </>
      )}

      {step === 'character' && (
        <div className={cstyles.character}>
          <div className={cstyles.portrait}>
            {form.firstName.trim() && form.lastName.trim() ? (
              <Face
                id={ownFaceId(`${form.firstName.trim()} ${form.lastName.trim()}`)}
                age={age ?? DEFAULT_AGE}
                gender={form.gender}
                colors={clubColors(form.clubId ?? '')}
                size={176}
              />
            ) : (
              <span className={cstyles.noFace}>
                <Icon name="person" size={72} />
              </span>
            )}
            <div>
              <p className={styles.dim}>{t('newGame.characterHint')}</p>
              <p className={styles.dim}>{t('newGame.faceHint')}</p>
            </div>
          </div>
        <div className={styles.formRow}>
          <div className={cstyles.field}>
            <label htmlFor="first-name">{t('newGame.firstName')}</label>
            <FocusInput id="first-name" focusKey="first-name" maxLength={30} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} />
          </div>
          <div className={cstyles.field}>
            <label htmlFor="last-name">{t('newGame.lastName')}</label>
            <FocusInput id="last-name" focusKey="last-name" maxLength={30} value={form.lastName} onChange={(e) => set('lastName', e.target.value)} />
          </div>
          <OptionGroup
            label={t('newGame.gender')}
            titled
            value={form.gender}
            onChange={(v) => set('gender', v)}
            options={[
              { value: 'm', label: t('newGame.genderOption.m') },
              { value: 'f', label: t('newGame.genderOption.f') },
            ]}
          />
          <div className={cstyles.field}>
            <label htmlFor="age-input">{t('newGame.age', AGE_RANGE)}</label>
            <FocusInput
              id="age-input"
              focusKey="age-input"
              inputMode="numeric"
              value={form.ageText}
              aria-invalid={age === null}
              onChange={(e) => set('ageText', e.target.value)}
            />
          </div>
          <OptionGroup
            label={t('newGame.occupation')}
            titled
            value={form.occupation}
            onChange={(v) => set('occupation', v)}
            options={occupationIds().map((id) => ({
              value: id,
              topic: `word.newGame.${id}` as const,
              label:
                age !== null && !occupationFitsAge(id, age)
                  ? `${t(`career.occupation.${id}`)} ${t('newGame.occupationUnfit')}`
                  : t(`career.occupation.${id}`),
            }))}
          />
          <div className={cstyles.field}>
            <label htmlFor="city-input">{t('newGame.city')}</label>
            <FocusInput id="city-input" focusKey="city-input" maxLength={40} value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value, neighbourhood: '' }))} />
            <p className={styles.dim}>{t('newGame.cityHint')}</p>
          </div>
          {hoods && (
            <Dropdown
              label={t('newGame.neighbourhood')}
              topic="word.newGame.neighbourhood"
              focusKey="hood-toggle"
              value={form.neighbourhood}
              onChange={(v) => set('neighbourhood', v)}
              options={[
                { value: '', label: t('newGame.neighbourhoodNone') },
                ...hoods.options.map((n) => {
                  const zone = neighbourhoodZoneKey(n);
                  return { value: n, label: zone ? t(zone) : n };
                }),
              ]}
            />
          )}
          {canHavePartner(age) && (
            <div className={cstyles.field}>
              <OptionGroup
                label={t('newGame.partner')}
                titled
                value={form.partner}
                onChange={(v) => set('partner', v)}
                options={(['none', 'f', 'm'] as const).map((v) => ({
                  value: v,
                  label: t(`newGame.partnerOption.${v}`),
                  ...(v === 'none' ? {} : { topic: 'word.newGame.partner' as const }),
                }))}
              />
              <p className={styles.dim}>{t('newGame.partnerHint')}</p>
            </div>
          )}
          {charError && (
            <p role="alert" className={styles.notice}>
              {t(charError)}
            </p>
          )}
          {nav}
        </div>
        </div>
      )}

      {step === 'orientation' && (
        <div className={styles.formRow}>
          <h2><FactWord topic="word.newGame.orientation" label={t('newGame.orientationTitle')} stop={false} /></h2>
          <p>{t('newGame.orientationExplain')}</p>
          <OptionGroup
            label={t('newGame.orientation')}
            value={form.axis}
            onChange={(v) => set('axis', v)}
            options={IDEOLOGY_AXES.map((a) => ({ value: a, label: t(`ideology.axis.${a}`) }))}
          />
          {form.axis !== 'apolitical' && (
            <OptionGroup<IntensityLevel>
              label={t('newGame.intensity')}
              titled
              value={form.intensity}
              onChange={(v) => set('intensity', v)}
              options={(['low', 'medium', 'high'] as const).map((l) => ({
                value: l,
                label: t(`newGame.intensityOption.${l}`),
              }))}
            />
          )}
          <p className={styles.dim}>{t('newGame.orientationLater')}</p>
          {nav}
        </div>
      )}
    </div>
  );
}
