import { CASH_KINDS } from '@/sim/economy/ledger';
import { useTranslation } from 'react-i18next';
import type { GroupDetailView } from '@/sim/group/views';
import { FocusButton } from '../components/FocusButton';
import { Figure } from '../components/Figure';
import { FocusStop } from '../components/FocusStop';
import { GroupCash, LegalFund } from '../components/Money';
import { NameText } from '../components/NameLink';
import { FactWord, ScreenWord } from '../guide/Words';
import type { Topic } from '../guide/rules';
import { SortHeader, TableBox, useSort } from '../components/Table';
import type { SortColumns } from '../components/sorting';
import { formatCurrency, formatDate } from '../format';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { QueryView } from './football/common';
import { signedDelta } from './fanbases/logic';
import { GroupGoalsPanel } from './goals/GroupGoalsPanel';
import { NoGroup, RestartPanel } from './group/RestartPanel';
import { JoinNotice } from './group/JoinNotice';
import { MotionPanel } from './group/MotionPanel';
import { RoleProposalCard, SplitOfferCard } from './group/Offers';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';
import gstyles from './group/group.module.css';
import { GroupPatch } from '../art/GroupPatch';

const STAT_KEYS = ['respect', 'reputation', 'publicImage', 'cohesion', 'heat'] as const;
/** Respect and attention of the group are not those of one person: they have their own box. */
const TOPIC = { respect: 'groupRespect', reputation: 'reputation', publicImage: 'publicImage', cohesion: 'cohesion', heat: 'groupHeat' } as const;
/** The numbers that count up or down to the new value. */
const COUNTED: ReadonlySet<string> = new Set(['respect', 'cohesion', 'heat']);
const TERM_KEYS = ['relations', 'results', 'morale', 'factions', 'ideology'] as const;
const TERM_TOPIC = {
  relations: 'word.group.relations',
  results: 'word.group.results',
  morale: 'word.group.morale',
  factions: 'word.group.factionsTerm',
  ideology: 'word.group.ideologyTerm',
} as const;

function Stats({ g }: { g: GroupDetailView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <div className={styles.panel}>
      <h2>{t('groupUi.statsTitle')}</h2>
      <dl className={styles.figures}>
        {STAT_KEYS.map((k) => (
          <div key={k}>
            <dt><FactWord topic={`stat.${TOPIC[k]}`} label={t(`groupUi.stat.${k}`)} /></dt>
            <dd>
              <Figure
                id={`group:${g.id}:${k}`}
                value={Math.round(g.stats[k])}
                better={!g.ours ? 'neither' : k === 'heat' ? 'lower' : 'higher'}
                count={COUNTED.has(k)}
              />
            </dd>
          </div>
        ))}
        <div>
          <dt><FactWord topic="stat.honour" label={t('honourUi.title')} /></dt>
          <dd>
            <Figure id={`group:${g.id}:honour`} value={g.honour.value} better={g.ours ? 'higher' : 'neither'} />
          </dd>
        </div>
        <div>
          <dt><FactWord topic="stat.tension" label={t('groupUi.factionTension')} /></dt>
          <dd>
            <Figure id={`group:${g.id}:tension`} value={g.factionTension} better={g.ours ? 'lower' : 'neither'} />
          </dd>
        </div>
      </dl>
      {g.honour.reasons.length > 0 && (
        <>
          <h3><FactWord topic="word.group.honourReasons" label={t('honourUi.reasonsTitle')} /></h3>
          <ul className={styles.list} data-testid="group-honour">
            {g.honour.reasons.map((r, i) => (
              <FocusStop key={`${r.date}:${r.kind}:${i}`}>
                {t(`honourUi.kind.${r.kind}`)} ({signedDelta(r.delta)})
                <span className={styles.dim}>
                  {' '}
                  {formatDate(r.date, language, false)}
                  {r.club && ` · ${r.club}`}
                </span>
              </FocusStop>
            ))}
          </ul>
        </>
      )}
      {(g.solidarity || g.ours) && (
        <>
          <h3><FactWord topic="word.group.solidarity" label={t('solidarityUi.title')} /></h3>
          <ul className={styles.list} data-testid="group-solidarity">
            {g.solidarity ? (
              <>
                <FocusStop>
                  {t(`solidarityUi.kind.${g.solidarity.kind}`)}
                  <span className={styles.dim}> {formatDate(g.solidarity.date, language, false)}</span>
                </FocusStop>
                <FocusStop>
                  {t(`solidarityUi.means.${g.solidarity.means}`)}, {t(`solidarityUi.how.${g.solidarity.show ? 'shown' : 'quiet'}`)}
                </FocusStop>
              </>
            ) : (
              <FocusStop>{t('solidarityUi.never')}</FocusStop>
            )}
          </ul>
        </>
      )}
      {/* The media screen is about our group only. */}
      {g.permissions.member && (
        <div className={styles.actions}>
          <FocusButton focusKey="group-media" onPress={() => uiStore.getState().setScreen('news')}>
            {t('mediaUi.openFromGroup')}
          </FocusButton>
        </div>
      )}
      {g.cohesionTerms && (
        <>
          <h3><FactWord topic="word.group.cohesionTerms" label={t('groupUi.cohesionTerms')} /></h3>
          <dl className={cstyles.stats}>
            {TERM_KEYS.map((k) => (
              <div key={k}>
                <dt><FactWord topic={TERM_TOPIC[k]} label={t(`groupUi.term.${k}`)} /></dt>
                <dd>{Math.round(g.cohesionTerms![k])}</dd>
              </div>
            ))}
            {g.cohesionTerms.meetingRoom > 0 && (
              <div>
                <dt><FactWord topic="word.group.meetingRoom" label={t('groupUi.meetingRoom')} /></dt>
                <dd>+{g.cohesionTerms.meetingRoom}</dd>
              </div>
            )}
            {g.cohesionTerms.honour !== undefined && (
              <div>
                <dt><FactWord topic="word.group.honourTerm" label={t('honourUi.title')} /></dt>
                <dd>{g.cohesionTerms.honour > 0 ? '+' : ''}{g.cohesionTerms.honour}</dd>
              </div>
            )}
          </dl>
        </>
      )}
    </div>
  );
}

function Finance({ g }: { g: GroupDetailView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const m = g.finance.monthly;
  const money = (n: number) => formatCurrency(n, language);
  const lines: [string, number][] = [
    ['dues', m.dues],
    ['bar', m.bar],
    ['cards', m.cards],
    ['rent', -m.rent],
    ['material', -m.material],
  ];
  return (
    <div className={styles.panel} data-testid="group-finance">
      <h2>{t('groupUi.financeTitle')}</h2>
      <dl className={styles.figures}>
        <div>
          <dt><FactWord topic="stat.treasury" label={t('groupUi.treasury')} /></dt>
          <dd>{g.ours ? <GroupCash /> : money(g.finance.treasury)}</dd>
        </div>
        <div>
          <dt><FactWord topic="stat.legalFund" label={t('groupUi.legalFund')} /></dt>
          <dd>{g.ours ? <LegalFund group={g.name} value={g.finance.legalFund} /> : money(g.finance.legalFund)}</dd>
        </div>
      </dl>
      <h3><FactWord topic="word.group.projection" label={t('groupUi.monthlyProjection')} /></h3>
      <dl className={cstyles.stats}>
        {lines.map(([k, v]) => (
          <div key={k}>
            <dt><FactWord topic={`word.finance.${k}`} label={t(`groupUi.finance.${k}`)} /></dt>
            <dd>{money(v)}</dd>
          </div>
        ))}
        <div>
          <dt><FactWord topic="word.finance.net" label={t('groupUi.finance.net')} /></dt>
          <dd>{money(m.net)}</dd>
        </div>
      </dl>
      {g.finance.ledger.length > 0 && <CashMovements months={g.finance.ledger} />}
      {/* The economy screen has the books of our group only. */}
      {g.ours && (
        <div className={styles.actions}>
          <FocusButton focusKey="group-economy" onPress={() => uiStore.getState().setScreen('economy')}>
            {t('groupUi.openEconomy')}
          </FocusButton>
        </div>
      )}
    </div>
  );
}

function CashMovements({ months }: { months: GroupDetailView['finance']['ledger'] }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const signed = (n: number) => `${n > 0 ? '+' : ''}${formatCurrency(n, language)}`;
  return (
    <div data-testid="cash-movements">
      <h3><FactWord topic="word.group.movements" label={t('groupUi.cashMovements')} /></h3>
      {months.map((entry) => {
        const total = CASH_KINDS.reduce((sum, k) => sum + (entry.lines[k] ?? 0), 0);
        const [year, month] = entry.month.split('-');
        return (
          <div key={entry.month}>
            <p>{t('groupUi.cashMonth', { month: `${month}/${year}`, amount: signed(total) })}</p>
            <dl className={cstyles.stats}>
              {CASH_KINDS.filter((k) => entry.lines[k]).map((k) => (
                <div key={k}>
                  <dt><FactWord topic={`word.finance.${k}`} label={t(`groupUi.finance.${k}`)} /></dt>
                  <dd>{signed(entry.lines[k] ?? 0)}</dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </div>
  );
}

function LineControl({ g }: { g: GroupDetailView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const push = (position: number, intensity: number) =>
    void actions.dispatch({ type: 'setGroupLine', position, intensity });
  const disabled = busy || g.push.onCooldown;
  return (
    <div className={styles.panel} data-testid="group-line">
      <h2><FactWord topic="word.group.line" label={t('groupUi.lineTitle')} /></h2>
      <p>
        {t('groupUi.ideology', {
          axis: t(`ideology.axis.${g.ideology.axis}`),
          intensity: g.ideology.intensity,
        })}
      </p>
      <p className={styles.dim}>{t('groupUi.lineHint')}</p>
      {g.push.onCooldown && <p className={styles.notice}>{t('groupUi.lineCooldown')}</p>}
      <div className={styles.actions}>
        <FocusButton disabled={disabled} onPress={() => push(-1, 0)}>
          {t('groupUi.line.left')}
        </FocusButton>
        <FocusButton disabled={disabled} onPress={() => push(1, 0)}>
          {t('groupUi.line.right')}
        </FocusButton>
        <FocusButton disabled={disabled} onPress={() => push(0, 10)}>
          {t('groupUi.line.moreIntense')}
        </FocusButton>
        <FocusButton disabled={disabled} onPress={() => push(0, -10)}>
          {t('groupUi.line.lessIntense')}
        </FocusButton>
      </div>
    </div>
  );
}

type FactionRow = GroupDetailView['factions'][number];
type FactionKey = 'leader' | 'size' | 'strength' | 'age';
const FACTION_COLUMNS: SortColumns<FactionRow, FactionKey> = {
  leader: { value: (f) => f.leader?.name ?? null, dir: 'asc' },
  size: { value: (f) => f.size, dir: 'desc' },
  strength: { value: (f) => f.strength, dir: 'desc' },
  age: { value: (f) => f.meanAge, dir: 'desc' },
};

function FactionsTable({ factions }: { factions: FactionRow[] }) {
  const { t } = useTranslation();
  const { sorted, head } = useSort(factions, FACTION_COLUMNS);
  const header = (key: FactionKey, left = false, topic?: Topic) => (
    <SortHeader label={t(`groupUi.faction.${key}`)} {...head(key)} topic={topic} className={left ? gstyles.left : undefined} />
  );
  return (
    <TableBox>
      <table className={gstyles.dense} data-testid="factions-table">
        <thead>
          <tr>
            <th scope="col" className={gstyles.left}>
              <FactWord topic="word.group.factionKind" label={t('groupUi.faction.kind')} />
            </th>
            {header('leader', true, 'word.group.factionLeader')}
            {header('size')}
            {header('strength', false, 'word.group.factionStrength')}
            {header('age')}
            {factions.some((f) => f.mood) && (
              <th scope="col" className={gstyles.left}>
                <FactWord topic="word.group.factionMood" label={t('groupUi.faction.mood')} />
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map((f) => (
            <tr key={f.id}>
              <td className={gstyles.left}>
                {t(`faction.kind.${f.kind}`)}
                {f.withProtagonist ? ` (${t('groupUi.faction.yours')})` : ''}
              </td>
              <td className={gstyles.left}>{f.leader?.name ?? '—'}</td>
              <td>{f.size}</td>
              <td>{f.strength}%</td>
              <td>{f.meanAge}</td>
              {f.mood && <td className={gstyles.left}>{t(`groupUi.mood.${f.mood}`)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </TableBox>
  );
}

function Body({ g }: { g: GroupDetailView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <>
      <div className={styles.panel}>
        <div className={styles.header}>
          <span
            className={gstyles.swatch}
            style={{ background: g.colors[0], borderColor: g.colors[1] }}
            aria-hidden="true"
          />
          {g.isHegemon && <span className={gstyles.badge}>{t('groupUi.hegemon')}</span>}
          {g.dissolved && <span className={gstyles.badge}>{t('groupUi.dissolved')}</span>}
        </div>
        <dl className={cstyles.stats}>
          <div>
            <dt>{t('groupScreen.founded')}</dt>
            <dd>{g.founded}</dd>
          </div>
          <div>
            <dt><FactWord topic="word.group.leader" label={t('groupScreen.leader')} /></dt>
            <dd>{g.leader ? g.leader.name : '—'}</dd>
          </div>
          <div>
            <dt><FactWord topic="word.group.size" label={t('groupScreen.membersCount')} /></dt>
            <dd>{t('groupUi.size', { detailed: g.size.detailed, base: g.size.base, total: g.size.total })}</dd>
          </div>
          <div>
            <dt><FactWord topic="word.group.hq" label={t('groupScreen.hq')} /></dt>
            <dd>{t(`groupUi.hq.${g.hq?.level ?? 'none'}`)}</dd>
          </div>
          <div>
            <dt><FactWord topic="word.group.orientation" label={t('groupUi.ideologyLabel')} /></dt>
            <dd>
              {t('groupUi.ideology', {
                axis: t(`ideology.axis.${g.ideology.axis}`),
                intensity: g.ideology.intensity,
              })}
            </dd>
          </div>
          <div>
            <dt>
              {g.permissions.member ? (
                <FactWord topic={`level.${g.permissions.level}`} label={t('groupUi.yourLevel')} />
              ) : (
                t('groupUi.yourLevel')
              )}
            </dt>
            <dd>{g.permissions.member ? g.permissions.level : t('groupUi.notMember')}</dd>
          </div>
        </dl>
        <div className={styles.actions}>
          <FocusButton onPress={() => uiStore.getState().setScreen('members')}>
            {t('groupUi.openMembers')}
          </FocusButton>
          <FocusButton onPress={() => uiStore.getState().setScreen('orgchart')}>
            {t('groupUi.openOrgChart')}
          </FocusButton>
          <FocusButton onPress={() => uiStore.getState().setScreen('curva')}>
            {t('groupUi.openCurva')}
          </FocusButton>
          {g.ours && (
            <FocusButton onPress={() => uiStore.getState().setScreen('inventory')}>
              {t('groupUi.openHq')}
            </FocusButton>
          )}
        </div>
      </div>

      {(g.proposals.length > 0 || g.splitOffer) && (
        <div className={styles.panel}>
          <h2><FactWord topic="word.group.offers" label={t('groupUi.offersTitle')} /></h2>
          {g.proposals.map((p) => (
            <RoleProposalCard key={p.id} proposal={p} />
          ))}
          {g.splitOffer && <SplitOfferCard offer={g.splitOffer} />}
        </div>
      )}

      {g.ours && <GroupGoalsPanel />}
      {g.ours && <MotionPanel />}

      <div className={styles.grid}>
        <Stats g={g} />
        <Finance g={g} />
      </div>

      <div className={styles.panel}>
        <h2><FactWord topic="word.group.board" label={t('groupUi.boardTitle')} /></h2>
        {g.board.length === 0 ? (
          <p className={styles.dim}>{t('groupUi.boardEmpty')}</p>
        ) : (
          <ul className={styles.list} data-testid="board-list">
            {g.board.map((b) => (
              <li key={b.id}>
                <FocusButton
                  variant="nav"
                  className={gstyles.nameButton}
                  onPress={() => uiStore.getState().openMember(b.id, g.id)}
                >
                  <span>
                    <NameText>{b.name}</NameText> · {b.roles.map((r) => t(`role.${r}.name`)).join(', ')} ·{' '}
                    {t('profile.respect')} {b.respect}
                  </span>
                </FocusButton>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={styles.panel}>
        <h2><FactWord topic="word.group.factions" label={t('groupUi.factionsTitle')} /></h2>
        {g.factions.length === 0 ? (
          <p className={styles.dim}>{t('groupUi.factionsEmpty')}</p>
        ) : (
          <FactionsTable factions={g.factions} />
        )}
      </div>

      {g.permissions.setLine && <LineControl g={g} />}

      {g.votes.length > 0 && (
        <div className={styles.panel}>
          <h2><FactWord topic="word.group.votes" label={t('groupUi.votesTitle')} /></h2>
          <ul className={styles.list}>
            {g.votes
              .slice()
              .reverse()
              .map((v, i) => (
                <li key={i}>
                  {t('groupUi.voteLine', {
                    roleId: v.roleId,
                    date: formatDate(v.date, language, false),
                    result: t(v.won ? 'groupUi.voteWon' : 'groupUi.voteLost'),
                    body: t(`groupUi.body.${v.body}`),
                  })}
                </li>
              ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** Group overview (sez. 12): identity, stats, board, factions, cash, line, offers. */
export function GroupScreen() {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const groupId = useUiStore((s) => s.groupId);
  const q = useSimQuery((c) => c.getGroupDetail(groupId ?? undefined), [snapshot, groupId]);
  const g = q.data;
  return (
    <section className={styles.screen} aria-labelledby="group-title">
      <div className={styles.header}>
        {g && <GroupPatch id={g.id} name={g.name} size={48} />}
        <h1 id="group-title"><ScreenWord screen="group" label={g ? g.name : t('groupScreen.title')} /></h1>
      </div>
      <RestartPanel />
      {q.errorKey === 'error.group.none' ? (
        <NoGroup here />
      ) : (
        <QueryView loading={q.loading} errorKey={q.errorKey} hasData={g !== null} retry={q.retry}>
          {g && !g.dissolved && !g.permissions.member && <JoinNotice group={g} />}
          {g && <Body g={g} />}
        </QueryView>
      )}
    </section>
  );
}
