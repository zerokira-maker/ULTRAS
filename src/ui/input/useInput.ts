/** Global input: keyboard shortcuts and gamepad polling. Mounted once in App. */
import { useEffect } from 'react';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { SEARCH_KEY } from '../search/SearchBar';
import { moveFocus } from './navigation';
import { gameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import { goBack } from './back';
import { performAction, type ControlDeps } from './controls';
import { closeBoxes, explainFocused } from './explain';
import { GamepadPoller } from './gamepad';
import { confirmElement, exitTextField } from './textField';

/** Continue, unless there is no game, a call is running or a dialog is open. */
export function triggerContinue(): void {
  const { snapshot, busy, actions } = gameStore.getState();
  if (!snapshot || busy || uiStore.getState().modalCount > 0) return;
  closeBoxes();
  void actions.continueGame();
}

function isNativeActivator(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.matches('button, a[href], input, textarea, select, summary, [role="button"], [role="link"]');
}

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

export const controlDeps: ControlDeps = {
  navigate: moveFocus,
  confirm() {
    const el = document.activeElement;
    confirmElement(el as HTMLElement | null, el === document.body);
  },
  back() {
    if (!exitTextField(document.activeElement as HTMLElement | null)) void goBack();
  },
  explain() {
    explainFocused(uiStore.getState().modalCount === 0);
  },
  cycleSection(step) {
    if (gameStore.getState().snapshot && uiStore.getState().modalCount === 0) uiStore.getState().cycleScreen(step);
  },
  continueGame: triggerContinue,
};

export function useInput(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const typing = isTextField(e.target);
      if (e.key === 'Escape' || (e.key === 'Backspace' && !typing)) {
        if (e.key === 'Escape' && exitTextField(e.target as HTMLElement)) {
          e.preventDefault();
        } else if (goBack()) e.preventDefault();
      } else if (e.key === ' ' && !typing && !isNativeActivator(e.target) && uiStore.getState().modalCount === 0) {
        // Space = Continue only away from controls; on buttons/links it keeps its native click.
        e.preventDefault();
        if (!e.repeat) triggerContinue();
      } else if ((e.key === 'c' || e.key === 'C') && !typing) {
        if (!e.repeat) triggerContinue();
      } else if ((e.key === 'h' || e.key === 'H') && !typing) {
        if (!e.repeat) controlDeps.explain();
      } else if (e.key === '/' && !typing) {
        if (gameStore.getState().snapshot && uiStore.getState().modalCount === 0) {
          e.preventDefault();
          void setFocus(SEARCH_KEY);
        }
      } else if ((e.key === 'i' || e.key === 'I') && !typing) {
        if (gameStore.getState().snapshot && uiStore.getState().modalCount === 0) {
          uiStore.getState().setScreen('inbox');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    const poller = new GamepadPoller();
    let frame = 0;
    const tick = (now: number) => {
      for (const action of poller.poll(Array.from(navigator.getGamepads()), now)) performAction(action, controlDeps);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
}
