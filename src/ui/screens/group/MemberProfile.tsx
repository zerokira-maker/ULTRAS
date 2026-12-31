import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MemberProfileView } from '@/sim/group/views';
import { Dialog } from '../../components/Dialog';
import { FocusButton } from '../../components/FocusButton';
import { NameText } from '../../components/NameLink';
import { OptionGroup } from '../../components/OptionGroup';
import { FactWord, RoleWord } from '../../guide/Words';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { uiStore } from '../../uiStore';
import { useSimQuery } from '../../sim/useSimQuery';
import { QueryView } from '../football/common';
import { AttributeSections } from './AttributeSections';
import { allowedDiscipline } from './logic';
import { useArrival } from './useArrival';
import styles from '../screens.module.css';
import cstyles from '../career/career.module.css';
import gstyles from './group.module.css';
import { PersonFace } from '../../art/PersonFace';

type Vote = 'for' | 'against';

function Actions({ m }: { m: MemberProfileView }) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const [vote, setVote] = useState<Vote>('for');
  const [confirmExpel, setConfirmExpel] = useState(false);
  const discipline = allowedDiscipline(m.actions.discipline);
  const { appointable, removable } = m.actions;
  if (discipline.length === 0 && appointable.length === 0 && removable.length === 0) return null;
  const run = (command: unknown) => void actions.dispatch(command);
  return (
    <section aria-label={t('membersUi.actionsTitle')} data-testid="member-actions">
      <h3><FactWord topic="word.members.actions" label={t('membersUi.actionsTitle')} /></h3>
      {discipline.length > 0 && (
        <div className={styles.actions}>
          {discipline.map((a) => (
            <FocusButton
              key={a}
              variant={a === 'expel' ? 'danger' : 'default'}
              hint={{ topic: `word.members.${a}`, name: t(`membersUi.discipline.${a}`) }}
              disabled={busy}
              onPress={() =>
                a === 'expel' ? setConfirmExpel(true) : run({ type: 'discipline', memberId: m.id, action: a })
              }
            >
              {t(`membersUi.discipline.${a}`)}
            </FocusButton>
          ))}
        </div>
      )}
      {appointable.length > 0 && (
        <>
          {appointable.some((r) => !r.direct) && (
            <OptionGroup<Vote>
              label={t('membersUi.yourVote')}
              value={vote}
              onChange={setVote}
              options={[
                { value: 'for', label: t('membersUi.voteFor') },
                { value: 'against', label: t('membersUi.voteAgainst') },
              ]}
            />
          )}
          <ul className={styles.list}>
            {appointable.map((r) => (
              <li key={r.roleId}>
                <FocusButton
                  disabled={busy}
                  onPress={() =>
                    run(
                      r.direct
                        ? { type: 'assignRole', memberId: m.id, roleId: r.roleId }
                        : { type: 'proposeAppointment', memberId: m.id, roleId: r.roleId, vote: vote === 'for' },
                    )
                  }
                >
                  {t(r.direct ? 'membersUi.assign' : 'membersUi.propose', { roleId: r.roleId })}
                </FocusButton>
              </li>
            ))}
          </ul>
        </>
      )}
      {removable.length > 0 && (
        <ul className={styles.list}>
          {removable.map((r) => (
            <li key={r}>
              <FocusButton
                disabled={busy}
                onPress={() => run({ type: 'removeRole', memberId: m.id, roleId: r })}
              >
                {t('membersUi.remove', { roleId: r })}
              </FocusButton>
            </li>
          ))}
        </ul>
      )}
      {confirmExpel && (
        <Dialog
          title={t('membersUi.expelTitle', { name: m.name })}
          onClose={() => setConfirmExpel(false)}
          actions={
            <>
              <FocusButton
                variant="danger"
                onPress={() => {
                  setConfirmExpel(false);
                  run({ type: 'discipline', memberId: m.id, action: 'expel' });
                }}
              >
                {t('common.confirm')}
              </FocusButton>
              <FocusButton onPress={() => setConfirmExpel(false)}>{t('common.cancel')}</FocusButton>
            </>
          }
        >
          <p>{t('membersUi.expelBody', { name: m.name })}</p>
        </Dialog>
      )}
    </section>
  );
}

/** Member profile: visible attributes, hidden ones as ranges ("?"), relations, faction, actions. */
/** onBack: the profile was opened from a message, so it is brought into view with the way back. */
export function MemberProfile({ memberId, onBack }: { memberId: string; onBack?: () => void }) {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getMemberProfile(memberId), [memberId, snapshot]);
  const m = q.data;
  const ref = useArrival(memberId, onBack !== undefined && m?.id === memberId);
  return (
    <article ref={ref} className={styles.panel} aria-live="polite" data-testid="member-profile">
      {onBack && (
        <div className={styles.actions}>
          <FocusButton focusKey="member-back" onPress={onBack}>
            {t('membersUi.backToMessage')}
          </FocusButton>
        </div>
      )}
      <QueryView loading={q.loading} errorKey={q.errorKey} hasData={m !== null} retry={q.retry}>
        {m && (
          <>
            <div className={gstyles.withCrest}>
              <PersonFace person={m} size={96} />
              <div>
            <h2>{m.name}</h2>
            <p className={styles.dim}>
              {t('profile.ageLine', { age: m.age })} ·{' '}
              {m.roles.length > 0 ? m.roles.map((r, i) => <Fragment key={r}>{i > 0 && ', '}<RoleWord roleId={r} /></Fragment>) : '—'}
              {m.historic ? ` · ${t('membersUi.historic')}` : ''}
            </p>
              </div>
            </div>
            <dl className={cstyles.stats}>
              <div>
                <dt><FactWord topic="stat.respect" label={t('profile.respect')} /></dt>
                <dd>{m.respect}</dd>
              </div>
              <div>
                <dt><FactWord topic="stat.relation" label={t('groupScreen.relation')} /></dt>
                <dd>{m.relation}</dd>
              </div>
              <div>
                <dt><FactWord topic="stat.morale" label={t('profile.morale')} /></dt>
                <dd>{m.morale}</dd>
              </div>
              <div>
                <dt><FactWord topic="stat.attachment" label={t('membersUi.attachment')} /></dt>
                <dd>{m.attachment}</dd>
              </div>
              <div>
                <dt><FactWord topic="stat.availability" label={t('membersUi.availability')} /></dt>
                <dd>{m.availability}</dd>
              </div>
              <div>
                <dt><FactWord topic="stat.condition" label={t('profile.fitness')} /></dt>
                <dd>{m.condition}</dd>
              </div>
              <div>
                <dt><FactWord topic="word.members.faction" label={t('membersUi.faction')} /></dt>
                <dd>{m.faction ? t(`faction.kind.${m.faction.kind}`) : t('membersUi.noFaction')}</dd>
              </div>
              <div>
                <dt><FactWord topic="stat.orientation" label={t('groupUi.ideologyLabel')} /></dt>
                <dd>
                  {t('groupUi.ideology', {
                    axis: t(`ideology.axis.${m.ideology.axis}`),
                    intensity: m.ideology.intensity,
                  })}
                </dd>
              </div>
              {m.suspendedDays > 0 && (
                <div>
                  <dt><FactWord topic="word.members.suspended" label={t('membersUi.suspended')} /></dt>
                  <dd>{t('membersUi.days', { days: m.suspendedDays })}</dd>
                </div>
              )}
            </dl>
            <Actions m={m} />
            <section aria-label={t('membersUi.relationsTitle')}>
              <h3><FactWord topic="word.members.relations" label={t('membersUi.relationsTitle')} /></h3>
              {m.relations.length === 0 ? (
                <p className={styles.dim}>{t('membersUi.noRelations')}</p>
              ) : (
                <ul className={styles.list} data-testid="relations-list">
                  {m.relations.map((r) => (
                    <li key={r.person.id}>
                      <FocusButton
                        variant="nav"
                        className={gstyles.nameButton}
                        onPress={() => uiStore.getState().openMember(r.person.id, m.groupId)}
                      >
                        <span>
                          <NameText>{r.person.name}</NameText> · {r.value}
                          {r.label
                            ? ` · ${t(`relationLabel.${r.label}`)}${r.label === 'mentor' ? ` (${t(r.isMentor ? 'membersUi.isMentor' : 'membersUi.hasMentor')})` : ''}`
                            : ''}
                        </span>
                      </FocusButton>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <AttributeSections attributes={m.attributes} hidden={m.hidden} />
          </>
        )}
      </QueryView>
    </article>
  );
}
