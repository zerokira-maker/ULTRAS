/** Spatial navigation setup (controller d-pad, keyboard arrows). Call once at startup. */
import { doesFocusableExist, getCurrentFocusKey, init, navigateByDirection, setFocus } from '@noriginmedia/norigin-spatial-navigation';

export function initNavigation(): void {
  init({
    // Move real DOM focus so screen readers, :focus-visible and native scrolling work.
    shouldFocusDOMNode: true,
    debug: false,
    visualDebug: false,
  });
}

/**
 * Down from Continue leads to the notice, when there is one: it is in the far corner, and does not stay long.
 * False = the focus has been moved here.
 */
export function leaveContinue(direction: string): boolean {
  if (direction !== 'down' || !doesFocusableExist('notice-open')) return true;
  void setFocus('notice-open');
  return false;
}

/** Moves the focus for the controller: the library asks the buttons about their arrows only for the keyboard. */
export function moveFocus(direction: string): void {
  if (getCurrentFocusKey() === 'continue' && !leaveContinue(direction)) return;
  void navigateByDirection(direction, {});
}
