import { useTranslation } from 'react-i18next';
import type { MatchPart } from '@/data/schemas/powersBalance';
import type { PartRight } from '@/sim/career/powers';
import type { OwnerRef } from '@/sim/support/views';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { FocusButton } from '../../components/FocusButton';
import { Answer, expectAnswer } from '../../components/Answer';
import styles from '../screens.module.css';

/**
 * Whose job a part of the match is when it is not the protagonist's own (sim/career/powers.ts): who sees to
 * it, and the button to offer himself where his role allows it; then, in its place, the answer. Nothing when he directs it.
 */
export function PartAccess({
  part,
  matchId,
  access,
  owner,
  open,
  onAsked,
}: {
  part: MatchPart;
  matchId: string;
  access: PartRight;
  owner: OwnerRef | null;
  /** The plan can still be changed. */
  open: boolean;
  onAsked: () => void;
}) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const busy = useGameStore((s) => s.busy);
  if (access === 'direct') return null;
  const id = `${matchId}-${part}`;
  if (access === 'granted' || access === 'refused') {
    const params = { who: owner?.name ?? t('powers.leader') };
    return (
      <div className={styles.actions} data-testid={`access-${part}`}>
        <Answer id={id} yes={access === 'granted'} title={t(`powers.${access}`, params)} text={t(`powers.${access}Why`, params)} />
      </div>
    );
  }
  const who = owner
    ? t('powers.who', { name: owner.name, role: t(`role.${owner.roleId}.name`) })
    : t('powers.nobody');
  return (
    <div className={styles.actions} data-testid={`access-${part}`}>
      <p className={styles.dim} role="status">
        {t(`powers.${access}`, { who })}
      </p>
      {access === 'ask' && open && (
        <FocusButton
          focusKey={`ask-${part}`}
          onPress={() => {
            if (busy) return;
            expectAnswer(id);
            void actions.dispatch({ type: 'askPlanPart', matchId, part }).then(onAsked);
          }}
        >
          {t('powers.askButton')}
        </FocusButton>
      )}
    </div>
  );
}
