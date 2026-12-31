import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { doesFocusableExist, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { useTranslation } from 'react-i18next';
import { ROLE_AREAS } from '@/data/schemas/content';
import type { CareerOptionsView, RoleOptionView } from '@/sim/career/views';
import { FocusButton } from '../../components/FocusButton';
import { FocusStop } from '../../components/FocusStop';
import { RoleWorkList, roleNames, roleSkills, useRequirements } from '../../guide/RoleSheet';
import { clubColors } from '../../art/ClubCrest';
import { Icon, type IconName } from '../../art/icons';
import { roleIcon } from '../../art/iconMap';
import { treeColors } from '../../art/color';
import { roleOf, ROLES } from '../../guide/rules';
import { FactWord } from '../../guide/Words';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { VerdictVoices } from './Verdict';
import { canApply, isNear, lacks, stateOf, type RoleState, type TreeState } from './logic';
import { columnOf, EDGES, leadsTo, linePath, neighbour, opensFrom, type Edge, type Tile } from './treeLines';
import styles from '../screens.module.css';
import tstyles from './tree.module.css';

const BADGE: Partial<Record<TreeState, IconName>> = { past: 'check', below: 'skip', open: 'arrow', applied: 'clock', locked: 'lock' };

/** The ring of the requirements he already meets, out of all of them. */
function Ring({ met, total }: { met: number; total: number }) {
  return (
    <svg className={tstyles.ring} viewBox="0 0 56 56" aria-hidden="true">
      <rect x="3" y="3" width="50" height="50" rx="14" />
      <path
        d="M28 3h11a14 14 0 0 1 14 14v22a14 14 0 0 1-14 14H17A14 14 0 0 1 3 39V17A14 14 0 0 1 17 3Z"
        pathLength={total}
        strokeDasharray={`${met} ${total}`}
      />
    </svg>
  );
}

function RoleTile({ roleId, state, met = 0, total = 0 }: { roleId: string; state: TreeState; met?: number; total?: number }) {
  const badge = BADGE[state];
  return (
    <span className={`${tstyles.tile} ${tstyles[state]}`} data-tile={roleId}>
      {state === 'near' && <Ring met={met} total={total} />}
      <Icon name={roleIcon(roleId)} size={26} />
      {badge && (
        <i className={tstyles.mark}>
          <Icon name={badge} size={12} />
        </i>
      )}
    </span>
  );
}

function Node({
  role,
  selected,
  link,
  lit,
  onPick,
  onArrow,
}: {
  role: RoleOptionView;
  selected: boolean;
  /** Leads to the picked role, or opens after it. */
  link: 'from' | 'to' | null;
  /** Just obtained. */
  lit: boolean;
  onPick: () => void;
  onArrow: (direction: string) => boolean;
}) {
  const { t } = useTranslation();
  const state = stateOf(role);
  const missing = lacks(role);
  const total = useRequirements(role.roleId).length;
  const shown: TreeState = isNear(role, total) ? 'near' : state;
  const met = total - missing.length;
  const words =
    shown === 'near'
      ? t('careerScreen.state.near', { met, total })
      : state === 'locked' && missing.length > 1
        ? t('careerScreen.state.lockedMany', { count: missing.length })
        : t(`careerScreen.state.${state}`, { what: missing.map((b) => t(`careerScreen.lack.${b}`)).join('') });
  // What the badge says already is only for who cannot see it.
  const said = shown === 'past' || shown === 'below' || shown === 'locked';
  return (
    <FocusButton
      focusKey={`role-${role.roleId}`}
      className={[tstyles.node, link ? tstyles.linked : '', lit ? tstyles.lit : ''].filter(Boolean).join(' ')}
      variant="nav"
      aria-pressed={selected}
      data-testid="role-node"
      data-state={state}
      data-near={shown === 'near' || undefined}
      onArrow={onArrow}
      onPress={onPick}
    >
      <RoleTile roleId={role.roleId} state={shown} met={met} total={total} />
      <strong className={selected ? tstyles.picked : undefined}>{t(`role.${role.roleId}.name`)}</strong>
      <span className={said ? tstyles.srOnly : tstyles.state}>{words}</span>
      {link && <span className={tstyles.srOnly}> · {t(`careerScreen.link.${link}`)}</span>}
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
  const next = opensFrom(roleId);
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
      <h2 className={tstyles.title}>
        <Icon name={roleIcon(roleId)} size={24} />
        {name}
      </h2>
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
        <FocusStop focusKey="role-first">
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

/** Where the tiles are, measured: the names take one, two or three lines. */
function useTiles() {
  const ref = useRef<HTMLDivElement>(null);
  const [tiles, setTiles] = useState<ReadonlyMap<string, Tile>>(new Map());
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => {
      const at = box.getBoundingClientRect();
      setTiles(
        new Map(
          [...box.querySelectorAll<HTMLElement>('[data-tile]')].map((el) => {
            const r = el.getBoundingClientRect();
            const id = el.dataset.tile as string;
            return [id, { col: columnOf(id), x: r.left - at.left + r.width / 2, y: r.top - at.top + r.height / 2, half: r.width / 2 }];
          }),
        ),
      );
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  return { ref, tiles };
}

/** The roles he had the last time the tree was drawn, by person: a new one lights up once. */
const known = new Map<string, ReadonlySet<string>>();
function useJustObtained(person: string, reached: ReadonlySet<string>): ReadonlySet<string> {
  const [fresh] = useState(() => {
    const before = known.get(person);
    return new Set(before ? [...reached].filter((id) => !before.has(id)) : []);
  });
  useEffect(() => {
    known.set(person, reached);
  }, [person, reached]);
  return fresh;
}

const LEGEND = [
  ['held', 'group-leader'],
  ['past', 'active-member'],
  ['below', 'drummer'],
  ['open', 'choreo-officer'],
  ['applied', 'treasurer'],
  ['near', 'security-team'],
  ['locked', 'capo-ultras'],
] as const;

/**
 * The tree of the roles (sez. 9), from left to right: the steps outside the group, the membership, six branches of
 * offices over three levels, then the board and the top. The lines are the rules of the game (treeLines.ts): lit where
 * he has been, dotted around the picked role.
 */
export function RoleTree({ view }: { view: CareerOptionsView }) {
  const { t } = useTranslation();
  const mine = view.roles.filter((r) => r.current).at(-1);
  const person = useGameStore((s) => s.snapshot?.protagonist.id ?? '');
  const clubId = useGameStore((s) => s.snapshot?.followedClub.id ?? '');
  const [picked, setPicked] = useState<string | null>(null);
  const { ref, tiles } = useTiles();
  const byId = useMemo(() => new Map(view.roles.map((r) => [r.roleId, r])), [view.roles]);
  const reached = useMemo(
    () => new Set(view.roles.filter((r) => ['held', 'past'].includes(stateOf(r))).map((r) => r.roleId)),
    [view.roles],
  );
  const fresh = useJustObtained(person, reached);
  const current = byId.get(picked ?? '') ?? mine ?? view.roles[0]!;
  const from = leadsTo(current.roleId);
  const to = opensFrom(current.roleId);

  // On the way in his own role is in sight, whatever its branch.
  const mineId = mine?.roleId;
  useEffect(() => {
    if (mineId) ref.current?.querySelector(`[data-tile="${mineId}"]`)?.closest('button')?.scrollIntoView({ block: 'nearest' });
  }, [mineId, ref]);

  const pick = (id: string) => {
    // Pressed again: into what is written about it.
    if (id === current.roleId) void setFocus(doesFocusableExist('role-action') ? 'role-action' : 'role-first');
    setPicked(id);
  };
  const arrow = (id: string) => (direction: string) => {
    const next = neighbour(id, direction, tiles);
    if (!next) return true;
    void setFocus(`role-${next}`);
    return false;
  };
  const node = (id: string) => {
    const role = byId.get(id);
    return (
      role && (
        <Node
          key={id}
          role={role}
          selected={id === current.roleId}
          link={from.includes(id) ? 'from' : to.includes(id) ? 'to' : null}
          lit={fresh.has(id)}
          onPick={() => pick(id)}
          onArrow={arrow(id)}
        />
      )
    );
  };
  const column = (level: number) => (
    <div className={tstyles.column} data-level={level} role="group" aria-label={t(`careerScreen.rows.${level}`)}>
      {ROLES.filter((r) => r.level === level && r.area === null)
        // The board is where the branches meet; the chants come straight from their own.
        .sort((a, b) => Number(b.id === 'chief-chant-leader') - Number(a.id === 'chief-chant-leader'))
        .map((r) => node(r.id))}
    </div>
  );
  // The faint ones first, so that the others stay whole.
  const rank = (e: Edge) => (reached.has(e.from) && reached.has(e.to) ? 2 : e.from === current.roleId || e.to === current.roleId ? 1 : 0);
  const lines = EDGES.map((e) => ({ ...e, rank: rank(e) })).sort((a, b) => a.rank - b.rank);
  return (
    <>
      <p className={styles.dim}>{t('careerScreen.rule')}</p>
      <div className={tstyles.layout}>
        <div
          className={`${styles.panel} ${tstyles.panel}`}
          role="group"
          aria-label={t('careerScreen.treeLabel')}
          data-testid="role-tree"
          style={treeColors(clubColors(clubId)) as CSSProperties}
        >
          <div className={tstyles.heads}>
            {(['0', '1', 'offices1', 'offices2', 'offices3', '4', '5'] as const).map((row) => (
              <h3 key={row}>
                <FactWord topic={`level.${row.slice(-1)}`} label={t(`careerScreen.rows.${row}`)} />
              </h3>
            ))}
          </div>
          <div ref={ref} className={tstyles.tree}>
            <svg className={tstyles.lines} aria-hidden="true">
              {lines.map((e) => {
                const d = linePath(e.from, e.to, tiles);
                return (
                  d && (
                    <path
                      key={`${e.from}>${e.to}`}
                      d={d}
                      pathLength={fresh.has(e.to) && e.rank === 2 ? 1 : undefined}
                      className={[tstyles[`line${e.rank}`], fresh.has(e.to) && e.rank === 2 ? tstyles.drawn : ''].filter(Boolean).join(' ')}
                    />
                  )
                );
              })}
            </svg>
            {column(0)}
            {column(1)}
            {ROLE_AREAS.map((a) => (
              <section key={a} className={tstyles.branch} aria-label={t(`careerScreen.area.${a}`)}>
                <h3>
                  <FactWord topic={`word.career.${a}`} label={t(`careerScreen.area.${a}`)} />
                </h3>
                {([1, 2, 3] as const).map((level) => (
                  <div key={level} className={tstyles.column}>
                    {ROLES.filter((r) => r.level === level && r.area === a).map((r) => node(r.id))}
                  </div>
                ))}
              </section>
            ))}
            {column(4)}
            {column(5)}
          </div>
          <ul className={tstyles.legend} aria-label={t('careerScreen.legend.label')}>
            {LEGEND.map(([state, roleId]) => (
              <li key={state}>
                <RoleSample roleId={roleId} state={state} />
                {t(`careerScreen.legend.${state}`)}
              </li>
            ))}
          </ul>
        </div>
        <Detail key={current.roleId} role={current} view={view} />
      </div>
    </>
  );
}

/** A tile of the legend: not one of the tree, so the lines do not look for it. */
function RoleSample({ roleId, state }: { roleId: string; state: TreeState }) {
  const badge = BADGE[state];
  return (
    <span className={`${tstyles.tile} ${tstyles[state]}`} aria-hidden="true">
      {state === 'near' && <Ring met={2} total={3} />}
      <Icon name={roleIcon(roleId)} size={26} />
      {badge && (
        <i className={tstyles.mark}>
          <Icon name={badge} size={12} />
        </i>
      )}
    </span>
  );
}
