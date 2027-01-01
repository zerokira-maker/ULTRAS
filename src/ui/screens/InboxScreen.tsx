import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenWord } from '../guide/Words';
import { useGameActions, useGameStore } from '../store/gameStore';
import { uiStore, useUiStore } from '../uiStore';
import { FocusButton } from '../components/FocusButton';
import { NamedText } from '../components/NamedText';
import { formatCurrency, formatDate, formatShortDate } from '../format';
import { DecisionPanel, TaskPanel, VacancyPanel } from './InboxActions';
import { OfferPanel, PROPOSAL_TITLE_KEY, SPLIT_OFFER_TITLE_KEY } from './group/Offers';
import { ClashStory } from './inbox/ClashStory';
import { Answer } from '../components/Answer';
import { VerdictPanel } from './career/Verdict';
import { messageToRead } from './inbox/logic';
import { useLanguage } from './shared';
import styles from './screens.module.css';
import { Icon } from '../art/icons';
import { MESSAGE_ICON } from '../art/iconMap';
import { PersonFace } from '../art/PersonFace';

const VERDICT = /^inbox\.career\.(applicationRejected|roleGranted)\./;
const ROLE_GRANTED = 'inbox.career.roleGranted.';
const CLASH_RESULT = 'inbox.clash.result.';

export function InboxScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const inbox = useGameStore((s) => s.snapshot?.inbox ?? []);
  const blockedBy = useGameStore((s) => s.snapshot?.blockedBy ?? null);
  const requested = useUiStore((s) => s.openMessageId);
  const actions = useGameActions();
  const [selectedId, setSelectedId] = useState<string | null>(() => uiStore.getState().openMessageId);

  // Asked to show a specific message (from Home or a blocked Continue): consume the request.
  useEffect(() => {
    if (requested === null) return;
    setSelectedId(requested);
    uiStore.setState({ openMessageId: null });
  }, [requested]);

  // Open on the message waiting to be read (or the newest one).
  useEffect(() => {
    if (selectedId === null && inbox.length > 0) {
      setSelectedId(messageToRead(inbox, blockedBy) ?? inbox[0]?.id ?? null);
    }
  }, [inbox, blockedBy, selectedId]);

  // After a Continue move to what is waiting; with nothing new the selection stays.
  const lastContinue = useGameStore((s) => s.lastContinue);
  const seenContinue = useRef(lastContinue);
  useEffect(() => {
    if (seenContinue.current === lastContinue) return;
    seenContinue.current = lastContinue;
    const waiting = messageToRead(inbox, blockedBy);
    if (waiting !== null) setSelectedId(waiting);
  }, [lastContinue, inbox, blockedBy]);

  const selected = inbox.find((m) => m.id === selectedId) ?? null;
  /** Who the message is from, or about: the first person it names. */
  const person = selected?.people?.[0];
  const sender = person?.look ? { ...person, look: person.look } : null;

  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  // A message on screen is a read one, however it got there (row, default, Home, Continue).
  const unreadSelectedId = selected && !selected.read ? selected.id : null;
  useEffect(() => {
    if (unreadSelectedId !== null) void actions.markRead(unreadSelectedId);
  }, [unreadSelectedId, actions]);

  return (
    <section className={styles.screen} aria-labelledby="inbox-title">
      <h1 id="inbox-title"><ScreenWord screen="inbox" label={t('inbox.title')} /></h1>
      {inbox.length === 0 ? (
        <p className={styles.dim}>{t('inbox.empty')}</p>
      ) : (
        <div className={styles.split}>
          <ul ref={listRef} className={`${styles.list} ${styles.msgList}`}>
            {inbox.map((m) => (
              <li key={m.id}>
                <FocusButton
                  variant="nav"
                  selected={m.id === selectedId}
                  className={styles.msgButton}
                  aria-current={m.id === selectedId ? 'true' : undefined}
                  onPress={() => setSelectedId(m.id)}
                >
                  <Icon name={MESSAGE_ICON[m.kind]} />
                  <span className={styles.msgText}>
                  <span className={m.read ? undefined : styles.unread}>{t(m.titleKey, m.params)}</span>
                  <span className={styles.dim}>
                    {formatShortDate(m.date, language)} · {m.read ? t('inbox.readLabel') : t('inbox.unreadLabel')}
                    {m.important ? ` · ${t('inbox.important')}` : ''}
                  </span>
                  </span>
                </FocusButton>
              </li>
            ))}
          </ul>
          <article className={styles.panel} aria-live="polite">
            {selected ? (
              <>
                <div className={styles.sender}>
                {sender && <PersonFace person={{ ...sender, ...sender.look }} size={64} />}
                <div>
                <NamedText
                  as="h2"
                  slot="title"
                  text={t(selected.titleKey, selected.params)}
                  people={selected.people}
                  messageId={selected.id}
                />
                <p className={styles.dim}>
                  <Icon name={MESSAGE_ICON[selected.kind]} inline />
                  {formatDate(selected.date, language)} · {t(`inbox.kind.${selected.kind}`)}
                </p>
                </div>
                </div>
                {VERDICT.test(selected.titleKey) && (
                  <Answer
                    key={selected.id}
                    id={`role-${selected.id}`}
                    yes={selected.titleKey.startsWith(ROLE_GRANTED)}
                    title={t(`verdict.${selected.titleKey.startsWith(ROLE_GRANTED) ? 'won' : 'lost'}`)}
                    text={t(`role.${selected.params?.roleId}.name`)}
                  />
                )}
                <NamedText
                  slot="body"
                  testId="message-body"
                  text={t(selected.bodyKey, selected.params)}
                  people={selected.people}
                  messageId={selected.id}
                />
                {selected.id === blockedBy && (
                  <p className={styles.notice} data-testid="decision-required">
                    {t('inbox.decisionRequired')}
                  </p>
                )}
                {selected.refId && selected.titleKey.startsWith(CLASH_RESULT) && <ClashStory clashId={selected.refId} />}
                {selected.titleKey === 'bannerMsg.ended.title' && (
                  <FocusButton variant="primary" focusKey="open-restart" onPress={() => uiStore.getState().setScreen(selected.bodyKey.endsWith('.fan') ? 'curva' : 'group')}>
                    {t(selected.bodyKey.endsWith('.fan') ? 'nav.curva' : 'restartUi.open')}
                  </FocusButton>
                )}
                {selected.refId && VERDICT.test(selected.titleKey) && <VerdictPanel id={selected.refId} />}
                {selected.money && (
                  <p data-testid="message-money">
                    {(['group', 'personal'] as const)
                      .filter((k) => selected.money?.[k])
                      .map((k) => {
                        const n = selected.money?.[k] ?? 0;
                        return t(`inbox.money.${k}`, { amount: `${n > 0 ? '+' : ''}${formatCurrency(n, language)}` });
                      })
                      .join(' · ')}
                  </p>
                )}
                {selected.vacancies && <VacancyPanel message={selected} />}
                {selected.kind === 'decision' && <DecisionPanel message={selected} />}
                {selected.kind === 'task' && <TaskPanel message={selected} />}
                {(selected.titleKey === PROPOSAL_TITLE_KEY || selected.titleKey === SPLIT_OFFER_TITLE_KEY) && (
                  <OfferPanel message={selected} />
                )}
              </>
            ) : (
              <p className={styles.dim}>{t('inbox.select')}</p>
            )}
          </article>
        </div>
      )}
    </section>
  );
}
