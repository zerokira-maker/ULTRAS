import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MatchPart } from '@/data/schemas/powersBalance';
import type { PartRight } from '@/sim/career/powers';
import type { OwnerRef } from '@/sim/support/views';
import { useGameActions, useGameStore } from '../../store/gameStore';
import { FocusButton } from '../../components/FocusButton';
import styles from '../screens.module.css';

/**
 * Whose job a part of the match is when it is not the protagonist's own (sim/career/powers.ts): who sees to
 * it, and the button to offer himself where his role allows it. Nothing when he directs it.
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
  // The button stays after the answer: the focus is on it.
  const [asked, setAsked] = useState(false);
  if (access === 'direct') return null;
  const who = owner
    ? t('powers.who', { name: owner.name, role: t(`role.${owner.roleId}.name`) })
    : t('powers.nobody');
  const free = access === 'ask' && open;
  return (
    <div className={styles.actions} data-testid={`access-${part}`}>
      <p className={styles.dim} role="status">
        {t(`powers.${access}`, { who })}
      </p>
      {(free || asked) && (
        <FocusButton
          focusKey={`ask-${part}`}
          aria-disabled={!free || undefined}
          onPress={() => {
            if (!free || busy) return;
            setAsked(true);
            void actions.dispatch({ type: 'askPlanPart', matchId, part }).then(onAsked);
          }}
        >
          {t('powers.askButton')}
        </FocusButton>
      )}
    </div>
  );
}
