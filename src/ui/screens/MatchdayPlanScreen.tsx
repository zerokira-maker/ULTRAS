import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MatchPart } from '@/data/schemas/powersBalance';
import { canEdit } from '@/sim/career/powers';
import { ASSIGNMENT_ROLES, type AssignmentRole } from '@/sim/support/types';
import type { MatchdayPlanView } from '@/sim/support/views';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { FocusButton } from '../components/FocusButton';
import { Failure, Loading } from '../components/States';
import { FocusInput } from '../components/FocusInput';
import { OptionGroup } from '../components/OptionGroup';
import { formatCurrency, formatShortDate } from '../format';
import { FactWord, ScreenWord } from '../guide/Words';
import { forecastText, impactText, useLanguage } from './shared';
import { CommonLine } from './curva/CommonLine';
import { CarriedPanel } from './matchplan/CarriedPanel';
import { OthersPanel, hasPanel } from './matchplan/OthersPanel';
import { PartAccess } from './matchplan/PartAccess';
import { moveId, slotAttribute, sortCandidates, toggleId } from './matchplan/logic';
import styles from './screens.module.css';
import { ChoreoArt } from '../art/ChoreoArt';
import { Icon } from '../art/icons';
import { CHANT_ICON } from '../art/iconMap';
import pstyles from './matchplan/matchplan.module.css';
import { SkyIcon } from '../art/SkyIcon';

type Patch = Record<string, unknown>;

/** Match plan (sez. 16.1): choreography, setlist, banners, assignments, protest, arrival. */
export function MatchdayPlanScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const snapshot = useGameStore((s) => s.snapshot);
  const busy = useGameStore((s) => s.busy);
  const planMatchId = useUiStore((s) => s.planMatchId);
  const [version, setVersion] = useState(0);
  const [bannerText, setBannerText] = useState('');
  const [bannerTopic, setBannerTopic] = useState<string>('support');
  const q = useSimQuery((c) => c.getMatchdayPlan(planMatchId ?? undefined), [snapshot?.date, planMatchId, version]);
  const view: MatchdayPlanView | null = q.data;

  const apply = useCallback(
    async (patch: Patch): Promise<boolean> => {
      if (!view?.match) return false;
      const res = await actions.dispatch({ type: 'updateMatchdayPlan', matchId: view.match.matchId, patch });
      setVersion((v) => v + 1);
      return res.ok;
    },
    [actions, view?.match],
  );

  if (!view) return q.errorKey ? <Failure errorKey={q.errorKey} onRetry={q.retry} /> : <Loading />;
  const { plan, access, limits } = view;
  const editable = view.lockedReason === null && !busy;
  const can = (part: MatchPart) => editable && canEdit(access[part]);
  const note = (part: MatchPart) =>
    // A yes is told in the list of the parts (OthersPanel), not once more in the panel it opens.
    view.match && access[part] !== 'granted' && (
      <PartAccess
        // The answer is for one match: another one starts anew.
        key={`${view.match.matchId}-${part}`}
        part={part}
        matchId={view.match.matchId}
        access={access[part]}
        owner={view.owners[part]}
        open={view.lockedReason === null}
        onAsked={() => setVersion((v) => v + 1)}
      />
    );
  const roles = ASSIGNMENT_ROLES.filter((role) => hasPanel(view, role));
  const nameOf = (id: string) => view.candidates.find((c) => c.id === id)?.name ?? id;
  const messageBanners = plan.banners.filter((b) => b.kind === 'message');
  const hasGroupBanner = plan.banners.some((b) => b.kind === 'group');
  const bannerInputs = (list: typeof plan.banners) =>
    list.map((b) => (b.kind === 'group' ? { kind: 'group' } : { kind: 'message', text: b.text, topic: b.topic }));
  const hintClass = (h: 'low' | 'medium' | 'high') =>
    h === 'low' ? pstyles.hintLow : h === 'high' ? pstyles.hintHigh : '';

  return (
    <section className={styles.screen} aria-labelledby="matchplan-title">
      <div className={styles.header}>
        <h1 id="matchplan-title"><ScreenWord screen="matchplan" label={t('matchday.title')} /></h1>
        {view.match && (
          <span className={styles.dim}>
            {formatShortDate(view.match.date, language)} · {view.match.kickoff} ·{' '}
            {view.match.home
              ? t('homeExt.vsHome', { opponent: view.match.opponentName })
              : t('homeExt.vsAway', { opponent: view.match.opponentName })}
          </span>
        )}
      </div>

      {!view.match ? (
        <p className={styles.dim}>{t('matchday.noMatch')}</p>
      ) : (
        <>
          {view.matches.length > 1 && (
            <OptionGroup<string>
              label={t('matchday.matchSelect')}
              options={view.matches.map((m) => ({
                value: m.matchId,
                label: `${formatShortDate(m.date, language)} · ${m.opponentName}`,
              }))}
              value={view.match.matchId}
              onChange={(id) => uiStore.getState().openMatchPlan(id)}
            />
          )}
          {view.lockedReason && (
            <p className={styles.notice} role="status">
              {t(`matchday.locked.${view.lockedReason}`)}
            </p>
          )}
          {/* What the group does that day is decided there. */}
          {view.lockedReason === 'sectorClosed' && (
            <div className={styles.actions}>
              <FocusButton focusKey="plan-society" onPress={() => uiStore.getState().setScreen('society')}>
                {t('clubUi.title')}
              </FocusButton>
            </div>
          )}
          {view.match.measures.map((m) => (
            <p key={m.kind} className={styles.notice} data-testid="plan-measure">
              {t('politics.ui.onMatch', { measure: t(`politics.kind.${m.kind}.name`), what: t(`politics.kind.${m.kind}.what`), until: m.until })}
            </p>
          ))}
          {view.match.home && view.match.guestsOut && (
            <p className={styles.notice} role="status" data-testid="plan-no-guests">
              {t('matchday.noGuests', { opponent: view.match.opponentName })}
            </p>
          )}
          <CommonLine matchId={view.match.matchId} />
          <div className={styles.panel}>
            <h2><FactWord topic="word.plan.preview" label={t('matchday.previewTitle')} /></h2>
            <p data-testid="plan-it">{t('matchday.preview', { base: view.it.base, planned: view.it.planned })}</p>
            {view.campaignLoss && (
              <p className={styles.dim} data-testid="plan-movement">
                {t('movementUi.plan', { points: view.campaignLoss.toLocaleString(language) })}
              </p>
            )}
            <p data-testid="plan-weather"><SkyIcon weather={view.match.weather} />{forecastText(t, view.match.weather)}</p>
            {impactText(t, view.match.impact) && (
              <p className={styles.dim} data-testid="plan-weather-effects">
                {impactText(t, view.match.impact)}
              </p>
            )}
            <p className={styles.dim}>
              {t('matchday.standing', { relation: view.clubRelation, heat: view.groupHeat })}
            </p>
          </div>

          {view.lockedReason !== 'noGroup' && <OthersPanel view={view} onAsked={() => setVersion((v) => v + 1)} />}

          <div className={pstyles.columns}>
            {hasPanel(view, 'choreography') && (
            <div className={styles.panel}>
              <h2><FactWord topic="word.plan.choreography" label={t('matchday.choreography.title')} /></h2>
              {note('choreography')}
              <div role="radiogroup" aria-label={t('matchday.choreography.title')} className={styles.list}>
                <FocusButton
                  role="radio"
                  aria-checked={plan.choreographyId === null}
                  selected={plan.choreographyId === null}
                  disabled={!can('choreography')}
                  onPress={() => void apply({ choreographyId: null })}
                >
                  {t('matchday.choreography.none')}
                </FocusButton>
                {view.choreographies.map((c) => (
                  <FocusButton
                    key={c.id}
                    role="radio"
                    className={`${pstyles.option} ${pstyles.withArt}`}
                    aria-checked={plan.choreographyId === c.id}
                    selected={plan.choreographyId === c.id}
                    disabled={!can('choreography')}
                    onPress={() => void apply({ choreographyId: c.id })}
                  >
                    <ChoreoArt id={c.id} kind={c.kind} clubId={snapshot?.followedClub.id ?? ''} />
                    <span className={pstyles.words}>
                    <strong>{t(`choreography.${c.id}.name`)}</strong>
                    <span className={styles.dim}>{t(`choreography.${c.id}.description`)}</span>
                    <span className={styles.dim}>
                      {t('matchday.choreography.facts', {
                        cost: formatCurrency(c.cost, language),
                        people: c.people,
                        days: c.prepDays,
                        auth: t(`matchday.authorization.${c.authorization}`),
                        gain: c.itGain,
                      })}
                    </span>
                    <span className={hintClass(c.risk)}>
                      {t('matchday.choreography.risk', { risk: t(`matchday.hint.${c.risk}`) })}
                      {c.illegal ? ` · ${t('matchday.choreography.illegal')}` : ''}
                    </span>
                    {c.weatherRisk && (
                      <span className={hintClass(c.weatherRisk)} data-testid="choreo-weather">
                        {t(`weatherUi.choreography.${c.weatherRisk}`)}
                      </span>
                    )}
                    </span>
                  </FocusButton>
                ))}
              </div>
            </div>
            )}

            {hasPanel(view, 'setlist') && (
            <div className={styles.panel}>
              <h2><FactWord topic="word.plan.setlist" label={t('matchday.setlist.title', { count: plan.chantSetlist.length, max: limits.setlist })} /></h2>
              {note('setlist')}
              <ol className={styles.list} data-testid="setlist">
                {plan.chantSetlist.map((id, i) => (
                  <li key={id} className={pstyles.inline}>
                    <span className={pstyles.grow}>
                      {i + 1}. {t(`chant.${id}.name`)}
                    </span>
                    <FocusButton
                      aria-label={t('matchday.setlist.up', { chant: t(`chant.${id}.name`) })}
                      disabled={!can('setlist') || i === 0}
                      onPress={() => void apply({ chantSetlist: moveId(plan.chantSetlist, i, -1) })}
                    >
                      {t('matchday.setlist.upShort')}
                    </FocusButton>
                    <FocusButton
                      aria-label={t('matchday.setlist.down', { chant: t(`chant.${id}.name`) })}
                      disabled={!can('setlist') || i === plan.chantSetlist.length - 1}
                      onPress={() => void apply({ chantSetlist: moveId(plan.chantSetlist, i, 1) })}
                    >
                      {t('matchday.setlist.downShort')}
                    </FocusButton>
                  </li>
                ))}
              </ol>
              <h3><FactWord topic="word.plan.library" label={t('matchday.setlist.library')} /></h3>
              <div className={styles.list}>
                {view.chants.map((c) => (
                  <FocusButton
                    key={c.id}
                    className={pstyles.option}
                    aria-pressed={c.position !== null}
                    selected={c.position !== null}
                    disabled={!can('setlist')}
                    onPress={() => {
                      const next = toggleId(plan.chantSetlist, c.id, limits.setlist);
                      if (next) void apply({ chantSetlist: next });
                      else actions.setError('error.matchday.plan.tooManyChants');
                    }}
                  >
                    <strong>
                      <Icon name={CHANT_ICON[c.type] ?? 'chant'} size={18} inline />
                      {t(`chant.${c.id}.name`)}
                    </strong>
                    <span className={styles.dim}>
                      {t('matchday.setlist.facts', {
                        type: t(`matchday.chantType.${c.type}`),
                        knowledge: c.knowledge,
                        difficulty: c.difficulty,
                        energy: c.energy,
                      })}
                      {c.offensive ? ` · ${t('matchday.setlist.offensive')}` : ''}
                    </span>
                  </FocusButton>
                ))}
              </div>
            </div>
            )}

            {hasPanel(view, 'banners') && (
            <div className={styles.panel}>
              <h2><FactWord topic="word.plan.banners" label={t('matchday.banners.title', { count: plan.banners.length, max: limits.banners })} /></h2>
              {note('banners')}
              <FocusButton
                aria-pressed={hasGroupBanner}
                selected={hasGroupBanner}
                disabled={!can('banners')}
                onPress={() =>
                  void apply({
                    banners: hasGroupBanner
                      ? bannerInputs(plan.banners.filter((b) => b.kind !== 'group'))
                      : [{ kind: 'group' }, ...bannerInputs(messageBanners)],
                  })
                }
              >
                <Icon name="banner" size={18} inline />
                {t('matchday.banners.group')}
              </FocusButton>
              <ul className={styles.list} data-testid="banners">
                {messageBanners.map((b) => (
                  <li key={b.id} className={pstyles.inline}>
                    <span className={pstyles.grow}>
                      <Icon name="banner" size={18} inline />“{b.text}” · {b.topic ? t(`matchday.topic.${b.topic}`) : ''}
                    </span>
                    <FocusButton
                      disabled={!can('banners')}
                      onPress={() =>
                        void apply({ banners: bannerInputs(plan.banners.filter((x) => x.id !== b.id)) })
                      }
                    >
                      {t('matchday.banners.remove')}
                    </FocusButton>
                  </li>
                ))}
              </ul>
              <label htmlFor="banner-text">{t('matchday.banners.text', { max: limits.bannerLength })}</label>
              <FocusInput
                id="banner-text"
                focusKey="banner-text"
                value={bannerText}
                maxLength={limits.bannerLength}
                disabled={!can('banners')}
                onChange={(e) => setBannerText(e.target.value)}
              />
              <OptionGroup<string>
                label={t('matchday.banners.topic')}
                options={view.topics.map((x) => ({
                  value: x.topic,
                  label: `${t(`matchday.topic.${x.topic}`)} (${t(`matchday.hint.${x.risk}`)})`,
                  topic: `word.plan.topic.${x.topic}` as const,
                }))}
                value={bannerTopic}
                onChange={setBannerTopic}
              />
              <FocusButton
                variant="primary"
                disabled={
                  !can('banners') || bannerText.trim() === '' || messageBanners.length >= limits.messageBanners
                }
                onPress={() =>
                  void apply({
                    banners: [...bannerInputs(plan.banners), { kind: 'message', text: bannerText, topic: bannerTopic }],
                  }).then((ok) => {
                    if (ok) setBannerText('');
                  })
                }
              >
                {t('matchday.banners.add')}
              </FocusButton>
            </div>
            )}

            {roles.length > 0 && (
            <div className={styles.panel}>
              <h2><FactWord topic="word.plan.assignments" label={t('matchday.assignments.title')} /></h2>
              {roles.map((role: AssignmentRole) => {
                const attr = slotAttribute(role);
                const chosen = plan.assignments[role];
                return (
                  <div key={role}>
                    <h3>
                      <Icon name={role === 'flagWavers' ? 'flag' : role === 'drummers' ? 'drum' : 'guard'} size={18} inline />
                      <FactWord
                        topic={`word.plan.${role}`}
                        label={t(`matchday.assignments.${role}`, { count: chosen.length, max: limits.assignments[role] })}
                      />
                    </h3>
                    {note(role)}
                    <div className={pstyles.candidates} role="group" aria-label={t(`matchday.assignments.${role}Label`)}>
                      {sortCandidates(view.candidates, role).map((c) => (
                        <FocusButton
                          key={c.id}
                          aria-pressed={chosen.includes(c.id)}
                          selected={chosen.includes(c.id)}
                          disabled={!can(role)}
                          onPress={() => {
                            const next = toggleId(chosen, c.id, limits.assignments[role]);
                            if (next) void apply({ assignments: { [role]: next } });
                            else actions.setError('error.matchday.plan.tooManyAssigned');
                          }}
                        >
                          {c.name} · {c[attr]}
                        </FocusButton>
                      ))}
                    </div>
                    {chosen.length > 0 && (
                      <p className={styles.dim}>{chosen.map(nameOf).join(', ')}</p>
                    )}
                  </div>
                );
              })}
            </div>
            )}

            {(hasPanel(view, 'protest') || hasPanel(view, 'arrival')) && (
            <div className={styles.panel}>
              {hasPanel(view, 'protest') && (
                <>
              <h2><FactWord topic="word.plan.protest" label={t('matchday.protest.title')} /></h2>
              {note('protest')}
              <div className={styles.list}>
                <OptionGroup<string>
                  label={t('matchday.protest.title')}
                  options={[
                    { value: 'none', label: t('matchday.protest.none'), topic: 'word.plan.protestNone' },
                    ...view.protests.map((p) => ({ value: p, label: t(`matchday.protest.${p}`), topic: `word.plan.${p}` as const })),
                  ]}
                  value={plan.protest ?? 'none'}
                  disabled={!can('protest')}
                  onChange={(v) => void apply({ protest: v === 'none' ? null : v })}
                />
              </div>
                </>
              )}
              {hasPanel(view, 'arrival') && (
                <>
              <h2><FactWord topic="word.plan.arrival" label={t('matchday.arrival.title')} /></h2>
              {note('arrival')}
              <OptionGroup<string>
                label={t('matchday.arrival.title')}
                options={view.arrivals.map((a) => ({ value: a, label: t(`matchday.arrival.${a}`), topic: `word.plan.${a}` as const }))}
                value={plan.arrival}
                disabled={!can('arrival')}
                onChange={(v) => void apply({ arrival: v })}
              />
                </>
              )}
            </div>
            )}

            {hasPanel(view, 'carried') && (
            <CarriedPanel
              view={view}
              editable={can('carried')}
              note={note('carried')}
              maxCarried={limits.maxCarried}
              onSet={(carried, equipmentChosen) => {
                void actions.dispatch({ type: 'setCarried', matchId: view.match!.matchId, carried, equipmentChosen }).then(() => setVersion((v) => v + 1));
              }}
            />
            )}

            </div>
        </>
      )}
    </section>
  );
}
