import { CASH_KINDS } from '@/sim/economy/ledger';
import { useTranslation } from 'react-i18next';
import type { GroupDetailView } from '@/sim/group/views';
import { FocusButton } from '../components/FocusButton';
import { NameText } from '../components/NameLink';
import { formatCurrency, formatDate } from '../format';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { useSimQuery } from '../sim/useSimQuery';
import { QueryView } from './football/common';
import { RoleProposalCard, SplitOfferCard } from './group/Offers';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import cstyles from './career/career.module.css';
import gstyles from './group/group.module.css';

const STAT_KEYS = ['respect', 'reputation', 'publicImage', 'cohesion', 'heat'] as const;
const TERM_KEYS = ['relations', 'results', 'morale', 'factions', 'ideology'] as const;

function Stats({ g }: { g: GroupDetailView }) {
  const { t } = useTranslation();
  return (
    <div className={styles.panel}>
      <h2>{t('groupUi.statsTitle')}</h2>
      <dl className={cstyles.stats}>
        {STAT_KEYS.map((k) => (
          <div key={k}>
            <dt>{t(`groupUi.stat.${k}`)}</dt>
            <dd>{Math.round(g.stats[k])}</dd>
          </div>
        ))}
        <div>
          <dt>{t('groupUi.factionTension')}</dt>
          <dd>{g.factionTension}</dd>
        </div>
      </dl>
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
          <h3>{t('groupUi.cohesionTerms')}</h3>
          <dl className={cstyles.stats}>
            {TERM_KEYS.map((k) => (
              <div key={k}>
                <dt>{t(`groupUi.term.${k}`)}</dt>
                <dd>{Math.round(g.cohesionTerms![k])}</dd>
              </div>
            ))}
            {g.cohesionTerms.meetingRoom > 0 && (
              <div>
                <dt>{t('groupUi.meetingRoom')}</dt>
                <dd>+{g.cohesionTerms.meetingRoom}</dd>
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
      <dl className={cstyles.stats}>
        <div>
          <dt>{t('groupUi.treasury')}</dt>
          <dd>{money(g.finance.treasury)}</dd>
        </div>
        <div>
          <dt>{t('groupUi.legalFund')}</dt>
          <dd>{money(g.finance.legalFund)}</dd>
        </div>
      </dl>
      <h3>{t('groupUi.monthlyProjection')}</h3>
      <dl className={cstyles.stats}>
        {lines.map(([k, v]) => (
          <div key={k}>
            <dt>{t(`groupUi.finance.${k}`)}</dt>
            <dd>{money(v)}</dd>
          </div>
        ))}
        <div>
          <dt>{t('groupUi.finance.net')}</dt>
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
      <h3>{t('groupUi.cashMovements')}</h3>
      {months.map((entry) => {
        const total = CASH_KINDS.reduce((sum, k) => sum + (entry.lines[k] ?? 0), 0);
        const [year, month] = entry.month.split('-');
        return (
          <div key={entry.month}>
            <p>{t('groupUi.cashMonth', { month: `${month}/${year}`, amount: signed(total) })}</p>
            <dl className={cstyles.stats}>
              {CASH_KINDS.filter((k) => entry.lines[k]).map((k) => (
                <div key={k}>
                  <dt>{t(`groupUi.finance.${k}`)}</dt>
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
      <h2>{t('groupUi.lineTitle')}</h2>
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
            <dt>{t('groupScreen.leader')}</dt>
            <dd>{g.leader ? g.leader.name : '—'}</dd>
          </div>
          <div>
            <dt>{t('groupScreen.membersCount')}</dt>
            <dd>{t('groupUi.size', { detailed: g.size.detailed, base: g.size.base, total: g.size.total })}</dd>
          </div>
          <div>
            <dt>{t('groupScreen.hq')}</dt>
            <dd>{t(`groupUi.hq.${g.hq?.level ?? 'none'}`)}</dd>
          </div>
          <div>
            <dt>{t('groupUi.ideologyLabel')}</dt>
            <dd>
              {t('groupUi.ideology', {
                axis: t(`ideology.axis.${g.ideology.axis}`),
                intensity: g.ideology.intensity,
              })}
            </dd>
          </div>
          <div>
            <dt>{t('groupUi.yourLevel')}</dt>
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
          <h2>{t('groupUi.offersTitle')}</h2>
          {g.proposals.map((p) => (
            <RoleProposalCard key={p.id} proposal={p} />
          ))}
          {g.splitOffer && <SplitOfferCard offer={g.splitOffer} />}
        </div>
      )}

      <div className={styles.grid}>
        <Stats g={g} />
        <Finance g={g} />
      </div>

      <div className={styles.panel}>
        <h2>{t('groupUi.boardTitle')}</h2>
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
        <h2>{t('groupUi.factionsTitle')}</h2>
        {g.factions.length === 0 ? (
          <p className={styles.dim}>{t('groupUi.factionsEmpty')}</p>
        ) : (
          <div className={gstyles.tableWrap}>
            <table className={gstyles.dense} data-testid="factions-table">
              <thead>
                <tr>
                  <th scope="col" className={gstyles.left}>
                    {t('groupUi.faction.kind')}
                  </th>
                  <th scope="col" className={gstyles.left}>
                    {t('groupUi.faction.leader')}
                  </th>
                  <th scope="col">{t('groupUi.faction.size')}</th>
                  <th scope="col">{t('groupUi.faction.strength')}</th>
                  <th scope="col">{t('groupUi.faction.age')}</th>
                </tr>
              </thead>
              <tbody>
                {g.factions.map((f) => (
                  <tr key={f.id}>
                    <td className={gstyles.left}>
                      {t(`faction.kind.${f.kind}`)}
                      {f.withProtagonist ? ` (${t('groupUi.faction.yours')})` : ''}
                    </td>
                    <td className={gstyles.left}>{f.leader?.name ?? '—'}</td>
                    <td>{f.size}</td>
                    <td>{f.strength}%</td>
                    <td>{f.meanAge}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {g.permissions.setLine && <LineControl g={g} />}

      {g.votes.length > 0 && (
        <div className={styles.panel}>
          <h2>{t('groupUi.votesTitle')}</h2>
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
      <h1 id="group-title">{g ? g.name : t('groupScreen.title')}</h1>
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={g !== null}>
        {g && <Body g={g} />}
      </QueryView>
    </section>
  );
}
