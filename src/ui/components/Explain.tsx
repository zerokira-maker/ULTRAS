/**
 * Small boxes that explain what is on the screen. They are only text: nothing to reach in them, so the focus never
 * has to go in.
 *
 *   Explain   a word. The mouse resting on it is enough; with a finger, the keyboard or a controller it is pressed
 *             (tap, Enter, A), and back (Esc, B), a second press or leaving it closes it.
 *   Hint      for what already does something when it is pressed (buttons, headers that sort): the mouse resting on
 *             it, a long press of a finger, or the key H / button Y while it has the focus.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { useFocusable } from '@noriginmedia/norigin-spatial-navigation';
import { useBackHandler } from '../input/back';
import { onCloseBoxes, registerBox } from '../input/explain';
import styles from './ui.module.css';

/** The mouse passing by opens nothing. */
const REST_MS = 250;
/** On a button it is there to press it: it has to stand still for longer. */
const HINT_REST_MS = 500;
/** Time to go from the word to its box. */
const LEAVE_MS = 120;
/** A finger kept on a button. */
const HOLD_MS = 450;
/** A finger that moves more than this is scrolling. */
const HOLD_SLACK = 10;
const GAP = 6;
const EDGE = 8;

export type Side = 'below' | 'beside';

interface BoxProps {
  id: string;
  anchor: HTMLElement;
  side?: Side;
  /** Opened by a press: it goes along when the page moves. */
  pinned: { readonly current: boolean };
  /** Drawn over something that is pressed: the mouse goes through it. */
  through?: boolean;
  onClose: () => void;
  onEnter?: () => void;
  onLeave?: () => void;
  children: ReactNode;
}

function Box({
  id,
  anchor,
  side = 'below',
  pinned,
  through = false,
  onClose,
  onEnter,
  onLeave,
  children,
}: BoxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const box = ref.current;
      if (!box) return;
      const word = anchor.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = box;
      let left = word.left;
      let top = word.top;
      if (side === 'beside') {
        left = word.right + GAP;
        if (left + w > innerWidth - EDGE) left = word.left - GAP - w;
      } else {
        // Under the word, over it when there is no room.
        const below = word.bottom + GAP;
        top = below + h <= innerHeight - EDGE ? below : word.top - GAP - h;
      }
      // Never out of the screen.
      setAt({
        left: Math.max(EDGE, Math.min(left, innerWidth - EDGE - w)),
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
    const outside = (e: Event) => {
      const target = e.target as Node;
      if (!anchor.contains(target) && !ref.current?.contains(target)) onClose();
    };
    addEventListener('scroll', moved, true);
    addEventListener('resize', onClose);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    const forget = onCloseBoxes(onClose);
    return () => {
      forget();
      removeEventListener('scroll', moved, true);
      removeEventListener('resize', onClose);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
    };
  }, [anchor, side, pinned, onClose]);

  return createPortal(
    <div
      ref={ref}
      id={id}
      role="tooltip"
      className={`${styles.explainBox} ${through ? styles.explainThrough : ''}`}
      style={at ? { left: at.left, top: at.top } : { visibility: 'hidden' }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
    >
      {children}
    </div>,
    document.body,
  );
}

/** While it is there, back (Esc, B) closes the box instead of leaving the screen. */
function BackCloses({ onClose }: { onClose: () => void }) {
  useBackHandler(onClose);
  return null;
}

export interface ExplainProps {
  /** The word on the screen. */
  children: ReactNode;
  /** What the box says: built only when it opens. */
  box: () => ReactNode;
  /** Takes the whole row it is in (attributes): easier to hit with a finger. */
  row?: boolean;
  /** False for a word the focus does not stop on (title of a screen): key H and button Y open it from anywhere. */
  stop?: boolean;
  focusKey?: string;
  className?: string;
}

export function Explain({ children, box, row = false, stop = true, focusKey, className }: ExplainProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef(0);
  /** Opened by a press: the mouse going away does not close it. */
  const pinned = useRef(false);
  const { ref, focused, focusSelf } = useFocusable<object, HTMLButtonElement>({
    ...(focusKey ? { focusKey } : {}),
    focusable: stop,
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
  useEffect(() => {
    const word = ref.current;
    return word ? registerBox(word, () => word.click()) : undefined;
  }, [ref]);
  const leave = () => {
    if (!pinned.current) wait(LEAVE_MS, false);
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        // A word, not something to do: for the tests, and for whoever counts the buttons of a panel.
        data-word=""
        tabIndex={stop ? undefined : -1}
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
        // The focus stays where it was.
        onMouseDown={stop ? undefined : (e) => e.preventDefault()}
        onBlur={close}
        onClick={() => {
          clearTimeout(timer.current);
          if (stop) focusSelf();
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
          <BackCloses onClose={close} />
          {box()}
        </Box>
      )}
    </>
  );
}

export interface HintProps {
  /** What it is about: it keeps its own press. Listened to directly, so that a disabled button explains itself too. */
  anchor: RefObject<HTMLElement | null>;
  box: () => ReactNode;
  side?: Side;
}

export function Hint({ anchor, box, side }: HintProps) {
  const id = useId();
  /** `rest`: the mouse is there. `asked`: a long press, the key H, the button Y. */
  const [open, setOpen] = useState<'rest' | 'asked' | null>(null);
  const pinned = useRef(false);
  pinned.current = open === 'asked';
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => {
    const el = anchor.current;
    if (!el) return;
    let timer = 0;
    /** Pressed: nothing opens over what comes next until the mouse has gone away. */
    let pressed = false;
    /** The finger has opened the box: letting go is not a press. */
    let held = false;
    let from = { x: 0, y: 0 };
    const stop = () => clearTimeout(timer);
    const after = (ms: number, act: () => void) => {
      stop();
      timer = window.setTimeout(act, ms);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        if (!pressed) after(HINT_REST_MS, () => setOpen((o) => o ?? 'rest'));
      } else if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > HOLD_SLACK) stop();
    };
    const leave = (e: PointerEvent) => {
      stop();
      if (e.pointerType !== 'mouse') return;
      pressed = false;
      setOpen((o) => (o === 'rest' ? null : o));
    };
    const down = (e: PointerEvent) => {
      stop();
      held = false;
      setOpen(null);
      if (e.pointerType === 'mouse') pressed = true;
      else {
        from = { x: e.clientX, y: e.clientY };
        after(HOLD_MS, () => {
          held = true;
          setOpen('asked');
        });
      }
    };
    const click = (e: Event) => {
      if (held) {
        held = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      } else {
        stop();
        setOpen(null);
      }
    };
    const up = () => {
      stop();
      // Where a long press gives no click, the next press is a real one.
      if (held) after(LEAVE_MS, () => (held = false));
    };
    const menu = (e: Event) => {
      if (held) e.preventDefault();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', click, true);
    el.addEventListener('contextmenu', menu);
    const forget = registerBox(el, () => setOpen((o) => (o === 'asked' ? null : 'asked')));
    return () => {
      stop();
      forget();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('click', click, true);
      el.removeEventListener('contextmenu', menu);
    };
  }, [anchor]);

  const shown = open !== null;
  useEffect(() => {
    const el = anchor.current;
    if (!shown || !el) return;
    const others = () => (el.getAttribute('aria-describedby') ?? '').split(' ').filter((x) => x && x !== id);
    el.setAttribute('aria-describedby', [...others(), id].join(' '));
    // Read again: the button may have changed its own meanwhile.
    return () => {
      const left = others();
      if (left.length > 0) el.setAttribute('aria-describedby', left.join(' '));
      else el.removeAttribute('aria-describedby');
    };
  }, [anchor, id, shown]);

  if (!shown || !anchor.current) return null;
  return (
    <Box id={id} anchor={anchor.current} side={side} pinned={pinned} through onClose={close}>
      <BackCloses onClose={close} />
      {box()}
    </Box>
  );
}
