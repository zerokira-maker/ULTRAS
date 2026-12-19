/**
 * Single "back" behaviour for Esc / Backspace / gamepad B.
 * Open dialogs push a handler (the last one wins); with none open the app
 * fallback runs (leave the current screen for Home / the start menu).
 */
import { useEffect, useRef } from 'react';

const stack: Array<() => void> = [];
let fallback: (() => void) | null = null;

export function setBackFallback(fn: (() => void) | null): void {
  fallback = fn;
}

export function goBack(): boolean {
  const top = stack[stack.length - 1];
  if (top) {
    top();
    return true;
  }
  if (fallback) {
    fallback();
    return true;
  }
  return false;
}

/** Registers `handler` as the back action while the component is mounted. */
export function useBackHandler(handler: () => void): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const entry = () => ref.current();
    stack.push(entry);
    return () => {
      const i = stack.lastIndexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, []);
}
