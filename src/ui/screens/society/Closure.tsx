import { useTranslation } from 'react-i18next';
import type { GameDate } from '@/core/date';
import type { ClosureChoice } from '@/sim/club/types';
import type { ClosureView } from '@/sim/club/views';
import { FocusStop } from '../../components/FocusStop';
import { FactWord } from '../../guide/Words';
import { useGameActions } from '../../store/gameStore';
import { useKeptFocus } from '../curva/useKeptFocus';
import { ActionRow } from './ActionRow';
import { closureAccess } from './logic';
import styles from '../screens.module.css';
import cstyles from '../curva/curva.module.css';
import sstyles from './society.module.css';

export const CLOSURE_FOCUS_KEY = 'closure-info';
const CHOICES: readonly ClosureChoice[] = ['outside', 'home'];

/** The match the curva stays out of, and what the group does that day. */
export function Closure({
  closure,
  leads,
  today,
}: {
  closure: ClosureView;
  leads: boolean;
  today: GameDate;
}) {
  const { t } = useTranslation();
  const actions = useGameActions();
  const kept = useKeptFocus(closure, [CLOSURE_FOCUS_KEY]);
  const { match, left, choice } = closure;
  const { buttons, reason } = closureAccess(closure, leads, today);
  return (
    <section
      {...kept}
      className={styles.panel}
      aria-labelledby="society-closure-title"
      data-testid="society-closure"
    >
      <h2 id="society-closure-title">
        <FactWord topic="word.society.closure" label={t('clubUi.closure.title')} />
      </h2>
      <ul className={styles.list}>
        <FocusStop focusKey={CLOSURE_FOCUS_KEY} className={sstyles.info}>
          <p className={styles.notice}>
            {match
              ? t('clubUi.closure.match', { opponent: match.opponent.name, date: match.date })
              : t('clubUi.closure.noMatch')}
          </p>
          {left > 1 && <p>{t('clubUi.closure.left', { left })}</p>}
          {match && (
            <p data-testid="closure-choice">
              <strong>{t(choice ? `clubUi.closure.${choice}.decided` : 'clubUi.closure.undecided')}</strong>
            </p>
          )}
          {buttons && <p className={cstyles.sub}>{t('clubUi.closure.until')}</p>}
          {reason && <p className={cstyles.sub}>{t(reason)}</p>}
        </FocusStop>
        {buttons &&
          CHOICES.map((c) => (
            <ActionRow
              key={c}
              id={`closure-${c}`}
              name={t(`clubUi.closure.${c}.name`)}
              label={t(choice === c ? 'clubUi.closure.chosen' : 'clubUi.closure.choose')}
              blockedKey={null}
              chosen={choice === c}
              onPress={() => {
                if (choice !== c) void actions.dispatch({ type: 'chooseClosure', choice: c });
              }}
            >
              <p className={cstyles.sub}>{t(`clubUi.closure.${c}.hint`)}</p>
            </ActionRow>
          ))}
      </ul>
    </section>
  );
}
