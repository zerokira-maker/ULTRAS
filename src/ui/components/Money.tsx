/** The two sums always on the screen, the same wherever they are shown: cash of the group and own money. */
import { createContext, useContext } from 'react';
import { useGameStore } from '../store/gameStore';
import { usePrefs } from '../prefs';
import { formatCurrency } from '../format';
import { Figure } from './Figure';

/**
 * Cash of the group and whose it is, from the same answer (from the shell): the cash of another group is not
 * a change of this one. Null until the first answer.
 */
export const CashOwner = createContext<{ group: string; treasury: number } | null>(null);

interface MoneyProps {
  /** What goes around the sum. */
  text?: (amount: string) => string;
  testId?: string;
  /** False inside a live region: a screen reader would read every step. */
  count?: boolean;
}

function Money({ id, value, text = (amount) => amount, testId, count = true }: MoneyProps & { id: string; value: number }) {
  const language = usePrefs((s) => s.language);
  const euro = (n: number) => formatCurrency(n, language);
  return (
    <Figure
      id={id}
      value={Math.round(value)}
      better="higher"
      count={count}
      show={(n) => text(euro(n))}
      showDelta={(n) => `${n > 0 ? '+' : ''}${euro(n)}`}
      testId={testId}
    />
  );
}

export function GroupCash(props: MoneyProps) {
  const owner = useContext(CashOwner);
  const treasury = useGameStore((s) => s.snapshot?.treasury ?? 0);
  const language = usePrefs((s) => s.language);
  if (owner) return <Money {...props} id={`cash:${owner.group}`} value={owner.treasury} />;
  const amount = formatCurrency(Math.round(treasury), language);
  return <span data-testid={props.testId}>{props.text?.(amount) ?? amount}</span>;
}

/** `group`: its name, from the same answer as the value. */
export function LegalFund({ group, value, ...props }: MoneyProps & { group: string; value: number }) {
  return <Money {...props} id={`fund:${group}`} value={value} />;
}

export function OwnMoney(props: MoneyProps) {
  return <Money {...props} id="money" value={useGameStore((s) => s.snapshot?.protagonist.personalMoney ?? 0)} />;
}
