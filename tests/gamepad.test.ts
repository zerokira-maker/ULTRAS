import { describe, expect, it, vi } from 'vitest';
import {
  GamepadPoller,
  REPEAT_DELAY_MS,
  REPEAT_INTERVAL_MS,
  readPad,
  type GamepadLike,
} from '@/ui/input/gamepad';
import { performAction, type ControlDeps } from '@/ui/input/controls';

function pad(pressed: number[] = [], axes: number[] = [0, 0]): GamepadLike {
  return { buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })), axes };
}

describe('gamepad mapping', () => {
  it('maps standard buttons to actions', () => {
    expect([...readPad(pad([0]))]).toEqual(['confirm']);
    expect([...readPad(pad([1]))]).toEqual(['back']);
    expect([...readPad(pad([4]))]).toEqual(['tabPrev']);
    expect([...readPad(pad([5]))]).toEqual(['tabNext']);
    expect([...readPad(pad([9]))]).toEqual(['continue']);
    expect([...readPad(pad([12, 15]))].sort()).toEqual(['right', 'up']);
  });

  it('applies a dead zone to the stick and picks the dominant axis', () => {
    expect(readPad(pad([], [0.3, -0.4])).size).toBe(0);
    expect([...readPad(pad([], [-0.9, 0.2]))]).toEqual(['left']);
    expect([...readPad(pad([], [0.6, 0.9]))]).toEqual(['down']);
  });

  it('fires once per press and repeats directions only', () => {
    const poller = new GamepadPoller();
    expect(poller.poll([pad([0, 13])], 0).sort()).toEqual(['confirm', 'down']);
    expect(poller.poll([pad([0, 13])], 100)).toEqual([]);
    expect(poller.poll([pad([0, 13])], REPEAT_DELAY_MS)).toEqual(['down']);
    expect(poller.poll([pad([0, 13])], REPEAT_DELAY_MS + REPEAT_INTERVAL_MS - 1)).toEqual([]);
    expect(poller.poll([pad([0, 13])], REPEAT_DELAY_MS + REPEAT_INTERVAL_MS)).toEqual(['down']);
    // released then pressed again fires immediately
    expect(poller.poll([pad()], 1000)).toEqual([]);
    expect(poller.poll([pad([0])], 1010)).toEqual(['confirm']);
  });

  it('ignores disconnected pads', () => {
    expect(new GamepadPoller().poll([null, pad([9])], 0)).toEqual(['continue']);
  });
});

describe('performAction', () => {
  it('routes each action to the right behaviour', () => {
    const deps: ControlDeps = {
      navigate: vi.fn(),
      confirm: vi.fn(),
      back: vi.fn(),
      explain: vi.fn(),
      cycleSection: vi.fn(),
      continueGame: vi.fn(),
    };
    performAction('left', deps);
    performAction('confirm', deps);
    performAction('back', deps);
    performAction('tabPrev', deps);
    performAction('tabNext', deps);
    performAction('continue', deps);
    performAction('explain', deps);
    expect(deps.navigate).toHaveBeenCalledWith('left');
    expect(deps.confirm).toHaveBeenCalledOnce();
    expect(deps.back).toHaveBeenCalledOnce();
    expect(deps.cycleSection).toHaveBeenNthCalledWith(1, -1);
    expect(deps.cycleSection).toHaveBeenNthCalledWith(2, 1);
    expect(deps.continueGame).toHaveBeenCalledOnce();
    expect(deps.explain).toHaveBeenCalledOnce();
  });

  it('Y asks for an explanation', () => {
    expect([...readPad(pad([3]))]).toEqual(['explain']);
  });
});
