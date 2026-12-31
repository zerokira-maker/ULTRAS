import { describe, expect, it, vi } from 'vitest';
import { confirmElement, exitTextField } from '@/ui/input/textField';
import { performAction, type ControlDeps } from '@/ui/input/controls';
import { readPad, type GamepadLike } from '@/ui/input/gamepad';

const fakePad = (pressed: number[]): GamepadLike => ({
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
  axes: [0, 0],
});

function field(tagName: string) {
  return { tagName, focus: vi.fn(), select: vi.fn(), click: vi.fn(), blur: vi.fn(), dataset: {} };
}

describe('gamepad on text fields', () => {
  it('A focuses and selects an input instead of clicking it', () => {
    const input = field('INPUT');
    confirmElement(input);
    expect(input.focus).toHaveBeenCalledOnce();
    expect(input.select).toHaveBeenCalledOnce();
    expect(input.click).not.toHaveBeenCalled();
  });

  it('A clicks buttons', () => {
    const button = field('BUTTON');
    confirmElement(button);
    expect(button.click).toHaveBeenCalledOnce();
    expect(button.focus).not.toHaveBeenCalled();
  });

  it('B leaves an input, and only an input', () => {
    const input = field('INPUT');
    expect(exitTextField(input)).toBe(true);
    expect(input.blur).toHaveBeenCalledOnce();
    expect(exitTextField(field('BUTTON'))).toBe(false);
  });

  it('fake gamepad A/B route through performAction to confirm/back', () => {
    const deps = { navigate: vi.fn(), confirm: vi.fn(), back: vi.fn(), explain: vi.fn(), cycleSection: vi.fn(), continueGame: vi.fn() } satisfies ControlDeps;
    for (const a of readPad(fakePad([0]))) performAction(a, deps);
    for (const a of readPad(fakePad([1]))) performAction(a, deps);
    expect(deps.confirm).toHaveBeenCalledOnce();
    expect(deps.back).toHaveBeenCalledOnce();
  });
});
