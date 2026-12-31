/**
 * Gamepad mapping (standard layout): pure logic, testable with fake pads.
 * A = confirm, B = back, Y = explain, LB/RB = previous/next section, Start = Continue,
 * D-pad or left stick = move (with dead zone and repeat).
 */
export type GamepadAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'confirm'
  | 'back'
  | 'explain'
  | 'tabPrev'
  | 'tabNext'
  | 'continue';

export interface GamepadLike {
  buttons: ReadonlyArray<{ pressed: boolean }>;
  axes: ReadonlyArray<number>;
}

export const BUTTON_ACTIONS: Readonly<Record<number, GamepadAction>> = {
  0: 'confirm',
  1: 'back',
  3: 'explain',
  4: 'tabPrev',
  5: 'tabNext',
  9: 'continue',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};

export const STICK_DEAD_ZONE = 0.5;
export const REPEAT_DELAY_MS = 400;
export const REPEAT_INTERVAL_MS = 120;

const DIRECTIONS: ReadonlySet<GamepadAction> = new Set(['up', 'down', 'left', 'right']);

export function isDirection(action: GamepadAction): boolean {
  return DIRECTIONS.has(action);
}

/** Actions currently held on one pad. */
export function readPad(pad: GamepadLike): Set<GamepadAction> {
  const active = new Set<GamepadAction>();
  pad.buttons.forEach((b, i) => {
    const action = BUTTON_ACTIONS[i];
    if (b.pressed && action) active.add(action);
  });
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  if (Math.max(Math.abs(x), Math.abs(y)) > STICK_DEAD_ZONE) {
    if (Math.abs(x) >= Math.abs(y)) active.add(x < 0 ? 'left' : 'right');
    else active.add(y < 0 ? 'up' : 'down');
  }
  return active;
}

/** Turns successive pad states into discrete actions (edge-triggered, directions repeat). */
export class GamepadPoller {
  private nextFire = new Map<GamepadAction, number>();

  poll(pads: ReadonlyArray<GamepadLike | null>, now: number): GamepadAction[] {
    const held = new Set<GamepadAction>();
    for (const pad of pads) if (pad) for (const a of readPad(pad)) held.add(a);

    const fired: GamepadAction[] = [];
    for (const action of held) {
      const next = this.nextFire.get(action);
      if (next === undefined) {
        fired.push(action);
        this.nextFire.set(action, isDirection(action) ? now + REPEAT_DELAY_MS : Infinity);
      } else if (now >= next) {
        fired.push(action);
        this.nextFire.set(action, now + REPEAT_INTERVAL_MS);
      }
    }
    for (const action of [...this.nextFire.keys()]) if (!held.has(action)) this.nextFire.delete(action);
    return fired;
  }
}
