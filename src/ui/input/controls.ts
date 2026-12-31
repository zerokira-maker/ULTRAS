/** Maps abstract input actions (gamepad) to app behaviour. Kept free of React for testing. */
import type { GamepadAction } from './gamepad';

export interface ControlDeps {
  navigate(direction: 'up' | 'down' | 'left' | 'right'): void;
  /** Presses the currently focused element. */
  confirm(): void;
  back(): void;
  /** Opens or closes the box of what has the focus. */
  explain(): void;
  cycleSection(step: 1 | -1): void;
  continueGame(): void;
}

export function performAction(action: GamepadAction, deps: ControlDeps): void {
  switch (action) {
    case 'up':
    case 'down':
    case 'left':
    case 'right':
      deps.navigate(action);
      break;
    case 'confirm':
      deps.confirm();
      break;
    case 'back':
      deps.back();
      break;
    case 'explain':
      deps.explain();
      break;
    case 'tabPrev':
      deps.cycleSection(-1);
      break;
    case 'tabNext':
      deps.cycleSection(1);
      break;
    case 'continue':
      deps.continueGame();
      break;
  }
}
