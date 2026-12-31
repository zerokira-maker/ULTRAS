/**
 * What explains itself when it is asked (key H, button Y): the element with the focus, or the first word inside it
 * (rows and cards that only take the focus), or the title of the screen when they have nothing to say.
 * Kept free of React, as controls.ts.
 */
const boxes = new WeakMap<Element, () => void>();

/** `toggle` opens and closes its box. The answer takes it back. */
export function registerBox(element: Element, toggle: () => void): () => void {
  boxes.set(element, toggle);
  return () => {
    boxes.delete(element);
  };
}

const open = new Set<() => void>();

/** A box that is open. The answer takes it back. */
export function onCloseBoxes(close: () => void): () => void {
  open.add(close);
  return () => {
    open.delete(close);
  };
}

/** The menu and Continue stay where they are when the screen or the day changes: their boxes would stay too. */
export function closeBoxes(): void {
  for (const close of [...open]) close();
}

/** `title`: false while a dialog is open, the screen is behind it. */
export function explainFocused(title: boolean): boolean {
  const focused = document.activeElement;
  const inside = () =>
    [...(focused?.closest('main, [role="dialog"]') ? focused.querySelectorAll('button') : [])].find((b) =>
      boxes.has(b),
    );
  const word = focused && (boxes.has(focused) ? focused : inside());
  const own = word && boxes.get(word);
  const heading = title ? document.querySelector('main h1 button') : null;
  const toggle = own ?? (heading && boxes.get(heading));
  toggle?.();
  return toggle !== undefined && toggle !== null;
}
