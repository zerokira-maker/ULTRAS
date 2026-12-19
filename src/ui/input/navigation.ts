/** Spatial navigation setup (controller d-pad, keyboard arrows). Call once at startup. */
import { init } from '@noriginmedia/norigin-spatial-navigation';

export function initNavigation(): void {
  init({
    // Move real DOM focus so screen readers, :focus-visible and native scrolling work.
    shouldFocusDOMNode: true,
    debug: false,
    visualDebug: false,
  });
}
