/** Numbers that say how they have changed: arrow, difference and colour, a short light, a count for the main ones. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PRESENTATION } from '@/data/presentation';
import { changeMemory, changeOf, toneOf, useChanges, type Better, type Change } from '../changes';
import { formatSigned } from '../format';
import { useMotionReduced } from '../motion';
import { usePrefs } from '../prefs';
import styles from './ui.module.css';

/** The arrow says which way, the colour whether it is good for the protagonist, and the words say both. */
export function ChangeMark({
  change,
  better,
  show,
  arrowOnly = false,
}: {
  change: Change;
  better: Better;
  show?: (delta: number) => string;
  /** No room for the difference: it is only read aloud. */
  arrowOnly?: boolean;
}) {
  const { t } = useTranslation();
  const language = usePrefs((s) => s.language);
  const tone = toneOf(change.delta, better);
  return (
    <span className={`${styles.change} ${styles[tone]}`} data-testid="change" data-tone={tone}>
      <span aria-hidden="true">{change.delta > 0 ? '▲' : '▼'}</span>
      <span className={arrowOnly ? styles.srOnly : undefined}>{show ? show(change.delta) : formatSigned(change.delta, language)}</span>
      <span className={styles.srOnly}> {t(`changes.${tone}`)}</span>
    </span>
  );
}

/** Lit once, the first time a change is seen. */
function Glow({ serial }: { serial: number }) {
  const [fresh] = useState(() => changeMemory.isNew(serial));
  useEffect(() => changeMemory.markPlayed(serial), [serial]);
  return fresh ? <span className={styles.glow} aria-hidden="true" /> : null;
}

function Count({ change, value, show, testId }: { change: Change; value: number; show: (n: number) => string; testId?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useMotionReduced();
  const [fresh] = useState(() => changeMemory.isNew(change.serial));
  const text = useRef(show);
  text.current = show;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !fresh || reduced) return;
    const { countMs } = PRESENTATION.interface.change;
    let frame = 0;
    let start = -1;
    const tick = (now: number) => {
      if (start < 0) start = now;
      const p = countMs > 0 ? Math.min(1, (now - start) / countMs) : 1;
      el.textContent = text.current(p < 1 ? Math.round(change.from + (value - change.from) * (1 - (1 - p) ** 3)) : value);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = text.current(value);
    };
    // One count for each change: `value` and `change.from` go with its serial.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, reduced]);
  return (
    <span ref={ref} data-testid={testId}>
      {show(value)}
    </span>
  );
}

export interface FigureProps {
  /** Of the value, the same wherever it is shown. */
  id: string;
  value: number;
  better: Better;
  /** Text of the value, with whatever goes around it. */
  show?: (value: number) => string;
  showDelta?: (delta: number) => string;
  /** Counts from the old value to the new one. */
  count?: boolean;
  /** On the value alone, without its change. */
  testId?: string;
  /** Instead of the text of the value. */
  children?: ReactNode;
}

export function Figure({ id, value, better, show = String, showDelta, count = false, testId, children }: FigureProps) {
  const change = useChanges()(id, value);
  return (
    <span className={styles.figure}>
      {change && <Glow key={change.serial} serial={change.serial} />}
      {count && change ? (
        <Count key={change.serial} change={change} value={value} show={show} testId={testId} />
      ) : (
        <span data-testid={testId}>{children ?? show(value)}</span>
      )}
      {change && <ChangeMark change={change} better={better} show={showDelta} />}
    </span>
  );
}

/** A value in a table, with its change in the margin: the columns stay where they are. */
export function CellChange({
  id,
  value,
  better,
  moment,
  arrowOnly = true,
  children,
}: {
  id: string;
  value: number;
  better: Better;
  moment?: string;
  arrowOnly?: boolean;
  /** The value as the table shows it. */
  children: ReactNode;
}) {
  const change = changeOf(id, value, moment);
  // Nothing around the value until there is something to say: tables have hundreds of them.
  if (!change) return <>{children}</>;
  return (
    <span className={styles.cell}>
      {children}
      <Glow key={change.serial} serial={change.serial} />
      <span className={styles.cellChange}>
        <ChangeMark change={change} better={better} arrowOnly={arrowOnly} />
      </span>
    </span>
  );
}
