import { useTranslation } from 'react-i18next';
import type { InboxMessage } from '@/core/world';
import type { RoleProposalView, SplitOfferView } from '@/sim/group/views';
import { FocusButton } from '../../components/FocusButton';
import { formatDate } from '../../format';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { useSimQuery } from '../../sim/useSimQuery';
import { useLanguage } from '../shared';
import styles from '../screens.module.css';

/** Accept / decline a role proposal made by an NPC (command answerRoleProposal). */
export function RoleProposalCard({ proposal }: { proposal: RoleProposalView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const answer = (accept: boolean) =>
    void actions.dispatch({ type: 'answerRoleProposal', proposalId: proposal.id, accept });
  return (
    <div className={styles.panel} data-testid="role-proposal">
      <p>
        {proposal.proposedBy
          ? t('groupUi.proposal.from', { name: proposal.proposedBy.name, roleId: proposal.roleId })
          : t('groupUi.proposal.anonymous', { roleId: proposal.roleId })}
      </p>
      <p className={styles.dim}>
        {t('groupUi.proposal.expires', { date: formatDate(proposal.expiresOn, language, false) })}
      </p>
      <div className={styles.actions}>
        <FocusButton variant="primary" disabled={busy} onPress={() => answer(true)}>
          {t('groupUi.proposal.accept')}
        </FocusButton>
        <FocusButton disabled={busy} onPress={() => answer(false)}>
          {t('groupUi.proposal.decline')}
        </FocusButton>
      </div>
    </div>
  );
}

/** Accept / decline the invitation of a dissident faction (command answerSplitOffer). */
export function SplitOfferCard({ offer }: { offer: SplitOfferView }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  const answer = (accept: boolean) => void actions.dispatch({ type: 'answerSplitOffer', accept });
  return (
    <div className={styles.panel} data-testid="split-offer">
      <p>
        {offer.asLeader
          ? t('groupUi.split.asLeader')
          : t('groupUi.split.invited', { group: offer.newGroupName ?? '' })}
      </p>
      <p className={styles.dim}>
        {t('groupUi.proposal.expires', { date: formatDate(offer.expiresOn, language, false) })}
      </p>
      <div className={styles.actions}>
        <FocusButton variant="primary" disabled={busy} onPress={() => answer(true)}>
          {t('groupUi.split.accept')}
        </FocusButton>
        <FocusButton disabled={busy} onPress={() => answer(false)}>
          {t('groupUi.split.decline')}
        </FocusButton>
      </div>
    </div>
  );
}

export const PROPOSAL_TITLE_KEY = 'inbox.career.proposal.title';
export const SPLIT_OFFER_TITLE_KEY = 'inbox.group.splitOffer.title';

/** Answer buttons of an inbox message that carries an offer (role proposal or split); nothing once answered. */
export function OfferPanel({ message }: { message: InboxMessage }) {
  const { t } = useTranslation();
  const snapshot = useGameStore((s) => s.snapshot);
  const q = useSimQuery((c) => c.getGroupDetail(), [snapshot, message.id]);
  const g = q.data;
  if (!g) return null;
  if (message.titleKey === PROPOSAL_TITLE_KEY) {
    const proposal = g.proposals.find((p) => p.id === message.refId);
    return proposal ? <RoleProposalCard proposal={proposal} /> : <p className={styles.dim}>{t('groupUi.offerClosed')}</p>;
  }
  return g.splitOffer ? <SplitOfferCard offer={g.splitOffer} /> : <p className={styles.dim}>{t('groupUi.offerClosed')}</p>;
}
