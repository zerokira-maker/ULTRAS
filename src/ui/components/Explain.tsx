/**
 * A word that explains itself: a small box opens beside it. The mouse resting on it is enough; with a finger, the
 * keyboard or a controller it is pressed (tap, Enter, A), and back (Esc, B), a second press or leaving it closes it.
 * The box is only text: nothing to reach in it, so the focus never has to go in.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { useBackHandler } from '../input/back';
import styles from './ui.module.css';

/** The mouse passing by opens nothing. */
const REST_MS = 250;
/** Time to go from the word to its box. */
const LEAVE_MS = 120;
const GAP = 6;
const EDGE = 8;

export interface ExplainProps {
  /** The word on the screen. */
  children: ReactNode;
  /** What the box says: built only when it opens. */
  box: () => ReactNode;
  /** Takes the whole row it is in (attributes): easier to hit with a finger. */
  row?: boolean;
  focusKey?: string;
  className?: string;
}

interface BoxProps {
  id: string;
  anchor: HTMLElement;
  /** Opened by a press: it goes along when the page moves. */
  pinned: { readonly current: boolean };
  onClose: () => void;
  onEnter: () => void;
  onLeave: () => void;
  children: ReactNode;
}

function Box({ id, anchor, pinned, onClose, onEnter, onLeave, children }: BoxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useBackHandler(onClose);

  useLayoutEffect(() => {
    const place = () => {
      const box = ref.current;
      if (!box) return;
      const word = anchor.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = box;
      const below = word.bottom + GAP;
      // Under the word, over it when there is no room, and never out of the screen.
      const top = below + h <= innerHeight - EDGE ? below : word.top - GAP - h;
      setAt({
        left: Math.max(EDGE, Math.min(word.left, innerWidth - EDGE - w)),
        top: Math.max(EDGE, Math.min(top, innerHeight - EDGE - h)),
      });
    };
    place();
    // The page moved under it. A press on a word at the edge moves the page by itself (the focus is brought into
    // view), so a box opened by a press follows its word; one the mouse opened would point at something else.
    const moved = (e: Event) => {
      const scroller = e.target as Node;
      if (!scroller.contains(anchor)) return;
      const word = anchor.getBoundingClientRect();
      const view =
        scroller instanceof Element ? scroller.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      if (pinned.current && word.bottom > view.top && word.top < view.bottom) place();
      else onClose();
    };
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!anchor.contains(target) && !ref.current?.contains(target)) onClose();
    };
    addEventListener('scroll', moved, true);
    addEventListener('resize', onClose);
    document.addEventListener('pointerdown', outside, true);
    return () => {
      removeEventListener('scroll', moved, true);
      removeEventListener('resize', onClose);
      document.removeEventListener('pointerdown', outside, true);
    };
  }, [anchor, pinned, onClose]);

  return createPortal(
    <div
      ref={ref}
      id={id}
      role="tooltip"
      className={styles.explainBox}
      style={at ? { left: at.left, top: at.top } : { visibility: 'hidden' }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
    >
      {children}
    </div>,
    document.body,
  );
}

export function Explain({ children, box, row = false, focusKey, className }: ExplainProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef(0);
  /** Opened by a press: the mouse going away does not close it. */
  const pinned = useRef(false);
  const { ref, focused, focusSelf } = useFocusable<object, HTMLButtonElement>({
    ...(focusKey ? { focusKey } : {}),
    onEnterPress: () => ref.current?.click(),
  });
  const wait = (ms: number, next: boolean) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(next), ms);
  };
  const close = useCallback(() => {
    clearTimeout(timer.current);
    pinned.current = false;
    setOpen(false);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const leave = () => {
    if (!pinned.current) wait(LEAVE_MS, false);
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={[
          styles.explain,
          row ? styles.explainRow : '',
          focused ? styles.focused : '',
          className ?? '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => e.pointerType === 'mouse' && !open && wait(REST_MS, true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && leave()}
        onBlur={close}
        onClick={() => {
          clearTimeout(timer.current);
          focusSelf();
          // Already open because the mouse is there: the press keeps it open.
          const next = !open || !pinned.current;
          pinned.current = next;
          setOpen(next);
        }}
      >
        {children}
      </button>
      {open && ref.current && (
        <Box
          id={id}
          anchor={ref.current}
          pinned={pinned}
          onClose={close}
          onEnter={() => clearTimeout(timer.current)}
          onLeave={leave}
        >
          {box()}
        </Box>
      )}
    </>
  );
}
