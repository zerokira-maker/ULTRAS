import { describe, expect, it } from 'vitest';
import { rootFontSize } from '@/ui/prefs';

describe('root font size', () => {
  it('grows with the screen from 1280x720 up, and never shrinks below it', () => {
    expect(rootFontSize(1280, 720, 'normal')).toBe(16);
    expect(rootFontSize(1920, 1080, 'normal')).toBe(24);
    expect(rootFontSize(3840, 2160, 'normal')).toBe(48);
    expect(rootFontSize(844, 390, 'normal')).toBe(16);
  });

  it('follows the tighter side, so that what fits at 1280x720 still fits', () => {
    expect(rootFontSize(3440, 1440, 'normal')).toBe(32);
    expect(rootFontSize(1920, 720, 'normal')).toBe(16);
    for (let w = 1280; w <= 3840; w += 37)
      for (let h = 720; h <= 2160; h += 41) {
        const px = rootFontSize(w, h, 'normal');
        expect(px * 80).toBeLessThanOrEqual(w);
        expect(px * 45).toBeLessThanOrEqual(h);
      }
  });

  it('keeps the text size chosen in the settings on top of it', () => {
    expect(rootFontSize(1280, 720, 'large')).toBeCloseTo(18.4);
    expect(rootFontSize(1920, 1080, 'xlarge')).toBeCloseTo(31.2);
  });
});
