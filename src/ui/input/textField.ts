/**
 * Text-field handling for the controller (duck-typed so it runs in Node tests).
 * A on a text field enters editing (focus + select); B leaves it.
 */
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';

export interface FieldLike {
  tagName?: string;
  dataset?: { focusKey?: string };
  focus?: () => void;
  select?: () => void;
  blur?: () => void;
  click?: () => void;
}

export function isTextFieldLike(el: FieldLike | null | undefined): boolean {
  const tag = el?.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA';
}

/** Gamepad A: text fields start editing, anything else is clicked. */
export function confirmElement(el: FieldLike | null | undefined, isBody = false): void {
  if (!el || isBody) return;
  if (isTextFieldLike(el)) {
    el.focus?.();
    el.select?.();
  } else {
    el.click?.();
  }
}

/** Leaves a text field, handing control back to spatial navigation. Returns true if one was active. */
export function exitTextField(el: FieldLike | null | undefined): boolean {
  if (!isTextFieldLike(el)) return false;
  el?.blur?.();
  const key = el?.dataset?.focusKey;
  if (key) {
    try {
      setFocus(key);
    } catch {
      // spatial navigation not initialised (tests)
    }
  }
  return true;
}
