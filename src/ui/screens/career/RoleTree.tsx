import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ROLE_AREAS } from '@/data/schemas/content';
import type { CareerOptionsView, RoleOptionView } from '@/sim/career/views';
import { FocusButton } from '../../components/FocusButton';
import { FocusStop } from '../../components/FocusStop';
import { RoleWorkList, roleNames, roleSkills, useRequirements } from '../../guide/RoleSheet';
import { opens, roleOf, ROLES } from '../../guide/rules';
import { FactWord } from '../../guide/Words';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { VerdictVoices } from './Verdict';
import { canApply, lacks, stateOf, type RoleState } from './logic';
import styles from '../screens.module.css';
import tstyles from './tree.module.css';

type Link = 'from' | 'to' | null;

function Node({
  role,
  selected,
  link,
  onPick,
}: {
  role: RoleOptionView;
  selected: boolean;
  link: Link;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const state = stateOf(role);
  const missing = lacks(role);
  return (
    <FocusButton
      focusKey={`role-${role.roleId}`}
      className={[tstyles.node, tstyles[state], link ? tstyles.linked : ''].filter(Boolean).join(' ')}
      selected={selected}
      aria-pressed={selected}
      data-testid="role-node"
      data-state={state}
      onPress={onPick}
    >
      <strong>{t(`role.${role.roleId}.name`)}</strong>
      <span className={tstyles.state}>
        {state === 'locked' && missing.length > 1
          ? t('careerScreen.state.lockedMany', { count: missing.length })
          : t(`careerScreen.state.${state}`, {
              what: missing.map((b) => t(`careerScreen.lack.${b}`)).join(''),
            })}
        {link && ` · ${t(`careerScreen.link.${link}`)}`}
      </span>
    </FocusButton>
  );
}

const COMMAND = {
  apply: 'applyForRole',
  withdraw: 'withdrawApplication',
  resign: 'resignRole',
} as const;

/** The one thing he can do about it now, if any. */
function actionOf(role: RoleOptionView, state: RoleState): keyof typeof COMMAND | null {
  if (state === 'held') return roleOf(role.roleId).base ? null : 'resign';
  if (state === 'applied') return 'withdraw';
  return canApply(role) ? 'apply' : null;
}

/** Everything about the role picked in the tree, and what can be done about it now. */
function Detail({ role, view }: { role: RoleOptionView; view: CareerOptionsView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const { roleId } = role;
  const name = t(`role.${roleId}.name`);
  const state = stateOf(role);
  const missing = lacks(role);
  const needs = useRequirements(roleId);
  const now = { respect: view.respect, days: view.daysInGroup } as const;
  const blockerOf = {
    role: 'requiresRole',
    respect: 'respect',
    days: 'daysInGroup',
    fee: 'money',
    months: 'window',
    vacancy: 'noVacancy',
  } as const;
  // What the list of what it takes does not say already.
  const others = role.blockers.filter(
    (b) =>
      b !== 'alreadyHeld' &&
      b !== 'pending' &&
      b !== 'notApplicable' &&
      !Object.values<string>(blockerOf).includes(b),
  );
  const last = view.verdicts.find((v) => v.roleId === roleId);
  const next = opens(roleId);
  const action = actionOf(role, state);
  // The button may go with the answer: then the focus goes back to the role in the tree.
  const kept = useKeptFocus(view, [`role-${roleId}`]);
  return (
    <aside
      {...kept}
      className={`${styles.panel} ${tstyles.detail}`}
      aria-live="polite"
      data-testid="role-detail"
    >
      <h2>{name}</h2>
      <p>{t(`role.${roleId}.description`)}</p>
      {role.leaves && state !== 'below' && (
        <p className={styles.notice}>{t('careerScreen.leaves', { roleId: role.leaves })}</p>
      )}
      <div className={styles.actions}>
        {action && (
          <FocusButton
            focusKey="role-action"
            variant={action === 'apply' ? 'primary' : action === 'resign' ? 'danger' : 'default'}
            // Not disabled: the focus is on it, and it stays there while the answer comes.
            aria-disabled={busy || undefined}
            aria-label={t(`careerScreen.${action}For`, { role: name })}
            onPress={() => !busy && void actions.dispatch({ type: COMMAND[action], roleId })}
          >
            {t(`careerScreen.${action}`)}
          </FocusButton>
        )}
        {role.chance && !role.applied && state !== 'below' && (
          <span className={styles.dim}>
            {t('careerScreen.chance', { chance: t(`careerScreen.chanceLevel.${role.chance}`) })}
          </span>
        )}
      </div>
      {role.weak.length > 0 && !role.applied && state !== 'below' && (
        <p data-testid="role-weak">
          {t('verdict.wouldHelp')} {role.weak.map((k) => t(`verdict.lack.${k}`)).join(' ')}
        </p>
      )}
      {last && (
        <>
          <h3>{t('verdict.last')}</h3>
          <VerdictVoices verdict={last} />
        </>
      )}
      {others.length > 0 && (
        <p className={styles.notice}>{others.map((b) => t(`error.career.${b}`)).join(' ')}</p>
      )}
      {!role.held && state !== 'below' && needs.length > 0 && (
        <>
          <h3><FactWord topic="word.career.needs" label={t('careerScreen.needsTitle')} /></h3>
          <ul className={styles.list} data-testid="role-needs">
            {needs.map(({ key, text }) => {
              if (key === 'ladder') return <FocusStop key={key}>{text}</FocusStop>;
              const done = !(missing as readonly string[]).includes(blockerOf[key]);
              return (
                <FocusStop key={key} className={done ? styles.dim : undefined}>
                  <span aria-hidden="true">{done ? '✓ ' : '✗ '}</span>
                  <span className={tstyles.srOnly}>{t(`careerScreen.${done ? 'ok' : 'missing'}`)}: </span>
                  {!done && (key === 'respect' || key === 'days')
                    ? t('careerScreen.now', { text, now: now[key] })
                    : text}
                </FocusStop>
              );
            })}
          </ul>
        </>
      )}
      {/* Stops for the focus: with a controller this is how the panel scrolls. */}
      <ul className={styles.list}>
        <FocusStop>
          <RoleWorkList roleId={roleId} />
        </FocusStop>
        <FocusStop>
          <b>{t('guide.skills')}</b> {roleSkills(t, roleId)}
        </FocusStop>
        <FocusStop>
          <b>{t('careerScreen.opensTitle')}:</b>{' '}
          {next.length > 0 ? roleNames(t, next) : t('careerScreen.opensNothing')}
        </FocusStop>
      </ul>
    </aside>
  );
}

/**
 * The tree of the roles (sez. 9): the steps outside the group and the membership, six branches of offices over
 * three levels, then the board and the top. The picked role shows which ones lead to it and which it opens.
 */
export function RoleTree({ view }: { view: CareerOptionsView }) {
  const { t } = useTranslation();
  const mine = view.roles.filter((r) => r.current).at(-1);
  const [picked, setPicked] = useState<string | null>(null);
  const byId = new Map(view.roles.map((r) => [r.roleId, r]));
  const current = byId.get(picked ?? '') ?? mine ?? view.roles[0]!;
  const from = roleOf(current.roleId).requires.anyRole;
  const to = opens(current.roleId);
  const node = (id: string) => {
    const role = byId.get(id);
    return (
      role && (
        <Node
          key={id}
          role={role}
          selected={id === current.roleId}
          link={from.includes(id) ? 'from' : to.includes(id) ? 'to' : null}
          onPick={() => setPicked(id)}
        />
      )
    );
  };
  const row = (level: number) => (
    <section className={tstyles.row} aria-label={t(`careerScreen.rows.${level}`)}>
      <h3>
        <FactWord topic={`level.${level}`} label={t(`careerScreen.rows.${level}`)} />
      </h3>
      <div className={tstyles.rowNodes}>
        {ROLES.filter((r) => r.level === level && r.area === null).map((r) => node(r.id))}
      </div>
    </section>
  );
  return (
    <>
      <p className={styles.dim}>{t('careerScreen.rule')}</p>
      <div className={tstyles.layout}>
        <div
          className={`${styles.panel} ${tstyles.tree}`}
          role="group"
          aria-label={t('careerScreen.treeLabel')}
          data-testid="role-tree"
        >
          {row(0)}
          {row(1)}
          <div className={tstyles.branches}>
            {ROLE_AREAS.map((a) => (
              <h3 key={a}>
                <FactWord topic={`word.career.${a}`} label={t(`careerScreen.area.${a}`)} />
              </h3>
            ))}
            {([1, 2, 3] as const).map((level) => (
              <div
                key={level}
                className={tstyles.level}
                role="group"
                aria-label={t(`careerScreen.rows.offices${level}`)}
              >
                <h3>
                  <FactWord topic={`level.${level}`} label={t(`careerScreen.rows.offices${level}`)} />
                </h3>
                {ROLE_AREAS.map((a) => (
                  <div key={a} className={tstyles.cell}>
                    {ROLES.filter((r) => r.level === level && r.area === a).map((r) => node(r.id))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {row(4)}
          {row(5)}
        </div>
        <Detail key={current.roleId} role={current} view={view} />
      </div>
    </>
  );
}
