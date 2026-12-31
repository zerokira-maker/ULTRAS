import { useTranslation } from 'react-i18next';
import { MATCH_PARTS, type MatchPart } from '@/data/schemas/powersBalance';
import { canEdit } from '@/sim/career/powers';
import type { MatchdayPlanView } from '@/sim/support/views';
import { FactWord } from '../../guide/Words';
import { useKeptFocus } from '../curva/useKeptFocus';
import { PartAccess } from './PartAccess';
import { choiceOf } from './logic';
import styles from '../screens.module.css';
import pstyles from './matchplan.module.css';

/** Parts with a panel of their own: his to decide and still open, or with something to tell from the gates. */
export const hasPanel = (view: MatchdayPlanView, part: MatchPart): boolean =>
  (view.lockedReason === null && canEdit(view.access[part])) ||
  (part === 'carried' && (view.prematch?.carried.length ?? 0) > 0);

/** What others decide for this match, one line each: who sees to it, what they chose, and the button to offer. */
export function OthersPanel({ view, onAsked }: { view: MatchdayPlanView; onAsked: () => void }) {
  const { t } = useTranslation();
  const kept = useKeptFocus(view, MATCH_PARTS.map((p) => `ask-${p}`));
  const match = view.match;
  // The trip has a screen of its own.
  const parts = MATCH_PARTS.filter((p) => p !== 'trip' && !hasPanel(view, p));
  if (!match || parts.length === 0) return null;
  const open = view.lockedReason === null;
  return (
    <section {...kept} className={styles.panel} aria-labelledby="plan-others-title" data-testid="plan-others">
      <h2 id="plan-others-title">
        <FactWord topic="word.plan.others" label={t(open ? 'planOthers.title' : 'planOthers.locked')} />
      </h2>
      {open && <p className={styles.dim}>{t('planOthers.intro')}</p>}
      <ul className={pstyles.others}>
        {parts.map((part) => {
          const choice = choiceOf(view, part);
          return (
            <li key={`${match.matchId}-${part}`} data-testid={`others-${part}`}>
              <span className={styles.dim}>{t(`guide.part.${part}`)}</span>
              <strong data-testid={`choice-${part}`}>
                {choice.length === 0
                  ? t('planOthers.nothing')
                  : choice.map((c) => ('text' in c ? c.text : t(c.key, c.params ?? {}))).join(', ')}
              </strong>
              <PartAccess
                part={part}
                matchId={match.matchId}
                access={view.access[part]}
                owner={view.owners[part]}
                open={open}
                onAsked={onAsked}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
